package com.wagerweave.rgs.rounds.services;

import com.wagerweave.rgs.audit.api.OperatorAudit;
import com.wagerweave.rgs.catalog.api.OfferCatalog;
import com.wagerweave.rgs.engine.api.TumbleGateway;
import com.wagerweave.rgs.rounds.api.RoundSettlement;
import com.wagerweave.rgs.rounds.repositories.RoundReadRepository;
import com.wagerweave.rgs.rounds.repositories.RoundReadRepository.StoredRound;
import com.wagerweave.rgs.rounds.repositories.RoundWriteRepository;
import com.wagerweave.rgs.rounds.repositories.RoundWriteRepository.Previous;
import com.wagerweave.rgs.rounds.repositories.RoundWriteRepository.Settlement;
import com.wagerweave.rgs.sessions.api.PlayerIdentity;
import com.wagerweave.rgs.sessions.api.PlayerSessions;
import com.wagerweave.rgs.wallet.api.Wallet;
import io.grpc.Status;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import rgs.v1.Rgs.Round;
import rgs.v1.Rgs.RoundStatus;
import rgs.v1.Rgs.RoundSummary;
import rgs.v1.Rgs.SpinRequest;
import tumble.v1.Tumble.GameMode;
import tumble.v1.Tumble.RoundInput;
import tumble.v1.Tumble.RoundResolution;
import tumble.v1.Tumble.SpinResponse;

@Service
@ConditionalOnProperty(name = "rgs.mode", havingValue = "sandbox")
class RoundSettlementService implements RoundSettlement {

    private static final Logger LOG = LoggerFactory.getLogger(RoundSettlementService.class);

    private final RoundWriteRepository rounds;

    private final TransactionTemplate transactions;

    private final RoundReadRepository history;

    private final PlayerSessions sessions;

    private final OfferCatalog offers;

    private final Wallet wallet;

    private final TumbleGateway engine;

    private final OperatorAudit audit;

    RoundSettlementService(RoundWriteRepository rounds, TransactionTemplate transactions, RoundReadRepository history,
            PlayerSessions sessions, OfferCatalog offers, Wallet wallet, TumbleGateway engine, OperatorAudit audit) {
        this.rounds = rounds;
        this.transactions = transactions;
        this.history = history;
        this.sessions = sessions;
        this.offers = offers;
        this.wallet = wallet;
        this.engine = engine;
        this.audit = audit;
    }

    @Override
    public Round spin(PlayerIdentity actor, SpinRequest request) {
        String invalid = "valid request ID, mode and base stake required";
        UUID requestId = RoundHistoryService.requireId(request.getRequestId(), invalid);
        if (request.getBaseBetMinor() <= 0 || request.getMode() == GameMode.UNRECOGNIZED) {
            throw Status.INVALID_ARGUMENT.withDescription(invalid).asRuntimeException();
        }
        UUID round = transactions.execute(transaction -> accept(actor, request, requestId));
        processPending(round);
        return history.read(history.find(actor.operator(), actor.player(), round));
    }

    private UUID accept(PlayerIdentity actor, SpinRequest request, UUID requestId) {
        sessions.lockPlayer(actor);
        Optional<Previous> previous = rounds.previous(actor, requestId);
        if (previous.isPresent()) {
            Previous saved = previous.get();
            if (!saved.offer().equals(actor.offer()) || saved.mode() != request.getModeValue()
                    || saved.bet() != request.getBaseBetMinor()) {
                throw Status.ALREADY_EXISTS.withDescription("request ID is bound to a different wager")
                    .asRuntimeException();
            }
            return saved.id();
        }
        if (!sessions.isActive(actor)) {
            throw Status.UNAUTHENTICATED.withDescription("launch or session is invalid or expired")
                .asRuntimeException();
        }
        if (rounds.hasPending(actor)) {
            throw Status.FAILED_PRECONDITION.withDescription("a previous round is pending").asRuntimeException();
        }
        int mode = request.getModeValue();
        long baseBet = request.getBaseBetMinor();
        long wager = offers.lockWagerPrice(actor.operator(), actor.offer(), actor.revision(), mode, baseBet)
            .orElseThrow(() -> Status.FAILED_PRECONDITION.withDescription("wager is unavailable for this session")
                .asRuntimeException());
        UUID round = rounds.open(actor, requestId, mode, baseBet, wager);
        if (!wallet.isSeamless(actor.operator())) {
            recordDebit(round, wallet.debit(actor.operator(), actor.player(), round, wager));
        }
        return round;
    }

    private void recordDebit(UUID round, Wallet.Debit debit) {
        if (debit.applied()) {
            rounds.saveDebitBalance(round, debit.balance());
        }
        else {
            rounds.complete(round, "rejected", 0, debit.balance());
        }
    }

    @Scheduled(fixedDelay = 1000)
    void recover() {
        rounds.dueForRecovery().forEach(this::processPending);
    }

    private void processPending(UUID round) {
        try {
            Optional<UUID> operator = rounds.claimAttempt(round);
            if (operator.isEmpty()) {
                return;
            }
            StoredRound stored = history.find(operator.get(), null, round);
            if (stored.summary().getStatus() == RoundStatus.ROUND_STATUS_PENDING && stored.balance() == null) {
                confirmDebit(stored);
                stored = history.find(operator.get(), null, round);
            }
            if (stored.summary().getStatus() == RoundStatus.ROUND_STATUS_PENDING) {
                finalizeRound(stored, engine.resolve(engineInput(stored.summary())));
            }
        }
        catch (RuntimeException error) {
            LOG.warn("Round {} awaiting recovery", round, error);
        }
    }

    private void confirmDebit(StoredRound stored) {
        var debit = wallet.debit(stored.operator(), stored.player(), stored.id(), stored.summary().getWagerMinor());
        transactions.executeWithoutResult(transaction -> {
            var current = rounds.lockForSettlement(stored.id());
            if (current.status().equals("pending") && current.balance() == null) {
                recordDebit(stored.id(), debit);
            }
        });
    }

    @Override
    public Round voidRound(UUID operator, String roundId, String rawReason) {
        String reason = rawReason.strip();
        if (reason.isEmpty() || reason.getBytes(StandardCharsets.UTF_8).length > 256 || reason.indexOf(0) >= 0) {
            throw Status.INVALID_ARGUMENT.withDescription("a void reason of up to 256 bytes is required")
                .asRuntimeException();
        }
        UUID round = RoundHistoryService.requireId(roundId, "valid round ID required");
        StoredRound stored = history.find(operator, null, round);
        if (stored.summary().getStatus() == RoundStatus.ROUND_STATUS_VOIDED) {
            return history.read(stored);
        }
        if (stored.summary().getStatus() != RoundStatus.ROUND_STATUS_PENDING) {
            throw Status.FAILED_PRECONDITION.withDescription("only pending rounds can be voided").asRuntimeException();
        }
        if (stored.balance() == null) {
            throw Status.FAILED_PRECONDITION.withDescription("wallet debit is awaiting confirmation")
                .asRuntimeException();
        }
        audit.record(operator, "round.void_requested", round, Map.of("reason", reason));
        RoundResolution resolution = engine.voidRound(engineInput(stored.summary()));
        finalizeRound(stored, resolution);
        if (!resolution.getVoided()) {
            throw Status.FAILED_PRECONDITION.withDescription("engine already resolved the round").asRuntimeException();
        }
        return history.read(history.find(operator, null, round));
    }

    private void finalizeRound(StoredRound stored, RoundResolution result) {
        RoundSummary accepted = stored.summary();
        SpinResponse playback = result.getPlayback();
        if (result.getVoided()) {
            if (result.hasPlayback() || result.getPayoutMinor() != 0) {
                throw new IllegalStateException("engine returned a void with a payout");
            }
        }
        else if (!result.hasPlayback() || playback.getBaseTimelineCount() == 0
                || !playback.getSpinId().equals(accepted.getId())
                || !playback.getMathFingerprint().equals(accepted.getMathFingerprint())
                || playback.getBaseBet() != accepted.getBaseBetMinor() / 100.0
                || playback.getBetCharged() != accepted.getWagerMinor() / 100.0 || result.getPayoutMinor() < 0
                || playback.getTotalWin() != result.getPayoutMinor() / 100.0) {
            throw new IllegalStateException("engine result does not match the accepted wager");
        }

        Long remoteBalance = wallet.isSeamless(stored.operator())
                ? (result.getVoided()
                        ? wallet.rollback(stored.operator(), stored.player(), stored.id(), accepted.getWagerMinor())
                        : wallet.credit(stored.operator(), stored.player(), stored.id(), result.getPayoutMinor()))
                : null;
        transactions.executeWithoutResult(transaction -> {
            Settlement current = rounds.lockForSettlement(stored.id());
            if (!current.status().equals("pending")) {
                return;
            }
            long balance = remoteBalance == null ? current.balance() : remoteBalance;
            String status = "settled";
            if (result.getVoided()) {
                if (remoteBalance == null) {
                    balance = wallet.rollback(stored.operator(), stored.player(), stored.id(),
                            accepted.getWagerMinor());
                }
                status = "voided";
            }
            else {
                if (remoteBalance == null && result.getPayoutMinor() > 0) {
                    balance = wallet.credit(stored.operator(), stored.player(), stored.id(), result.getPayoutMinor());
                }
                rounds.savePlayback(stored.id(), playback.toByteArray());
            }
            rounds.complete(stored.id(), status, result.getPayoutMinor(), balance);
        });
    }

    private static RoundInput engineInput(RoundSummary summary) {
        return RoundInput.newBuilder()
            .setRoundId(summary.getId())
            .setModeValue(summary.getModeValue())
            .setBaseBetMinor(summary.getBaseBetMinor())
            .setWagerMinor(summary.getWagerMinor())
            .setMathFingerprint(summary.getMathFingerprint())
            .build();
    }

}
