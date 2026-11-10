package com.wagerweave.rgs.rounds.services;

import com.wagerweave.rgs.audit.api.OperatorAudit;
import com.wagerweave.rgs.catalog.api.OfferCatalog;
import com.wagerweave.rgs.engine.api.PlinkoGateway;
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
import java.util.Arrays;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import plinko.v1.Plinko.DropOptions;
import plinko.v1.Plinko.ResolveRequest;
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

    private final PlinkoGateway plinko;

    private final OperatorAudit audit;

    RoundSettlementService(RoundWriteRepository rounds, TransactionTemplate transactions, RoundReadRepository history,
            PlayerSessions sessions, OfferCatalog offers, Wallet wallet, TumbleGateway engine, PlinkoGateway plinko,
            OperatorAudit audit) {
        this.rounds = rounds;
        this.transactions = transactions;
        this.history = history;
        this.sessions = sessions;
        this.offers = offers;
        this.wallet = wallet;
        this.engine = engine;
        this.plinko = plinko;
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
        DropOptions options = request.hasPlinkoOptions() ? PlinkoWager.canonical(request.getPlinkoOptions()) : null;
        byte[] encodedOptions = options == null ? null : options.toByteArray();
        Optional<Previous> previous = rounds.previous(actor, requestId);
        if (previous.isPresent()) {
            Previous saved = previous.get();
            if (!saved.offer().equals(actor.offer()) || saved.mode() != request.getModeValue()
                    || saved.bet() != request.getBaseBetMinor()
                    || !Arrays.equals(saved.plinkoOptions(), encodedOptions)) {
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
        if (options != null) {
            var offer = offers.revision(actor.operator(), actor.offer(), actor.revision());
            if (!offer.hasPlinkoBoard() || !offer.getGame().equals("plinko")) {
                throw Status.INVALID_ARGUMENT.withDescription("Plinko options require a Plinko offer")
                    .asRuntimeException();
            }
            PlinkoWager.selectedBoard(offer.getPlinkoBoard(), options);
            wager = Math.multiplyExact(wager, options.getBalls());
        }
        UUID round = rounds.open(actor, requestId, mode, baseBet, wager, encodedOptions);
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
                finalizeRound(stored, resolve(stored, false));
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
        Outcome resolution = resolve(stored, true);
        finalizeRound(stored, resolution);
        if (!resolution.voided()) {
            throw Status.FAILED_PRECONDITION.withDescription("engine already resolved the round").asRuntimeException();
        }
        return history.read(history.find(operator, null, round));
    }

    private Outcome resolve(StoredRound stored, boolean voidRound) {
        RoundSummary accepted = stored.summary();
        if (accepted.getGame().equals("plinko")) {
            return resolvePlinko(stored, voidRound);
        }
        RoundInput input = engineInput(accepted);
        RoundResolution result = voidRound ? engine.voidRound(input) : engine.resolve(input);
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
        return new Outcome(result.getVoided(), result.getPayoutMinor(), playback.toByteArray());
    }

    private Outcome resolvePlinko(StoredRound stored, boolean voidRound) {
        RoundSummary accepted = stored.summary();
        DropOptions options = accepted.hasPlinkoOptions() ? accepted.getPlinkoOptions() : null;
        var input = ResolveRequest.newBuilder()
            .setRoundId(accepted.getId())
            .setBetMinor(accepted.getBaseBetMinor())
            .setMathFingerprint(accepted.getMathFingerprint())
            .setVoidRound(voidRound);
        if (options != null) {
            input.setOptions(options);
        }
        var result = plinko.resolve(input.build());
        if (result.getVoided() && !result.hasOutcome()) {
            return new Outcome(true, 0, null);
        }
        var release = offers.revision(stored.operator(), stored.offer(), accepted.getOfferRevision()).getPlinkoBoard();
        var board = PlinkoWager.selectedBoard(release, options);
        var drop = result.getOutcome();
        if (result.getVoided() || !drop.getRoundId().equals(accepted.getId()) || !drop.getBoard().equals(board)
                || drop.getBetMinor() != accepted.getBaseBetMinor()) {
            throw new IllegalStateException("Plinko outcome does not match the accepted wager");
        }
        PlinkoWager.verifyPayout(accepted, drop);
        return new Outcome(false, drop.getPayoutMinor(), drop.toByteArray());
    }

    private void finalizeRound(StoredRound stored, Outcome result) {
        RoundSummary accepted = stored.summary();
        Long remoteBalance = wallet.isSeamless(stored.operator()) ? (result.voided()
                ? wallet.rollback(stored.operator(), stored.player(), stored.id(), accepted.getWagerMinor())
                : wallet.credit(stored.operator(), stored.player(), stored.id(), result.payout())) : null;
        transactions.executeWithoutResult(transaction -> {
            Settlement current = rounds.lockForSettlement(stored.id());
            if (!current.status().equals("pending")) {
                return;
            }
            long balance = remoteBalance == null ? current.balance() : remoteBalance;
            String status = "settled";
            if (result.voided()) {
                if (remoteBalance == null) {
                    balance = wallet.rollback(stored.operator(), stored.player(), stored.id(),
                            accepted.getWagerMinor());
                }
                status = "voided";
            }
            else {
                if (remoteBalance == null && result.payout() > 0) {
                    balance = wallet.credit(stored.operator(), stored.player(), stored.id(), result.payout());
                }
                rounds.savePlayback(stored.id(), result.playback());
            }
            rounds.complete(stored.id(), status, result.payout(), balance);
        });
    }

    private record Outcome(boolean voided, long payout, byte[] playback) {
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
