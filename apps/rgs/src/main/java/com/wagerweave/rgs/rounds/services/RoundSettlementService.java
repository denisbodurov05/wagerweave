package com.wagerweave.rgs.rounds.services;

import com.wagerweave.rgs.audit.api.OperatorAudit;
import com.wagerweave.rgs.catalog.api.OfferCatalog;
import com.wagerweave.rgs.engine.api.MinesGateway;
import com.wagerweave.rgs.engine.api.PlinkoGateway;
import com.wagerweave.rgs.engine.api.TumbleGateway;
import com.wagerweave.rgs.limits.api.WagerLimits;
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
import java.util.Objects;
import java.util.UUID;
import mines.v1.Mines;
import mines.v1.Mines.ApplyRequest;
import mines.v1.Mines.MoveRequest;
import mines.v1.Mines.OpenRequest;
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

    private final MinesGateway mines;

    private final OperatorAudit audit;

    private final WagerLimits limits;

    RoundSettlementService(RoundWriteRepository rounds, TransactionTemplate transactions, RoundReadRepository history,
            PlayerSessions sessions, OfferCatalog offers, Wallet wallet, TumbleGateway engine, PlinkoGateway plinko,
            MinesGateway mines, OperatorAudit audit, WagerLimits limits) {
        this.rounds = rounds;
        this.transactions = transactions;
        this.history = history;
        this.sessions = sessions;
        this.offers = offers;
        this.wallet = wallet;
        this.engine = engine;
        this.plinko = plinko;
        this.mines = mines;
        this.audit = audit;
        this.limits = limits;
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
        Integer mineCount = request.hasMineCount() ? request.getMineCount() : null;
        Integer spireRisk = request.hasSpireRisk() ? request.getSpireRiskValue() : null;
        Optional<Previous> previous = rounds.previous(actor, requestId);
        if (previous.isPresent()) {
            Previous saved = previous.get();
            if (!saved.offer().equals(actor.offer()) || saved.mode() != request.getModeValue()
                    || saved.bet() != request.getBaseBetMinor() || !Arrays.equals(saved.plinkoOptions(), encodedOptions)
                    || !Objects.equals(saved.mineCount(), mineCount) || !Objects.equals(saved.spireRisk(), spireRisk)) {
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
        var offer = offers.revision(actor.operator(), actor.offer(), actor.revision());
        if (spireRisk != null && (!offer.getGame().equals("spire") || spireRisk < 1 || spireRisk > 3
                || !Integer.valueOf(1).equals(mineCount))) {
            throw Status.INVALID_ARGUMENT.withDescription("provide a supported Spire risk and one mine per floor")
                .asRuntimeException();
        }
        if (spireRisk != null && offer.getMathVersion().equals("spire-3x8-v1")) {
            throw Status.FAILED_PRECONDITION.withDescription("publish an updated Spire offer to enable risk modes")
                .asRuntimeException();
        }
        if (isMines(offer.getGame()) != (mineCount != null)
                || (mineCount != null && (mineCount < 1 || mineCount > (offer.getGame().equals("spire") ? 2 : 24)))) {
            throw Status.INVALID_ARGUMENT.withDescription("provide a valid mine count for this game")
                .asRuntimeException();
        }
        if (options != null) {
            if (!offer.hasPlinkoBoard() || !offer.getGame().equals("plinko")) {
                throw Status.INVALID_ARGUMENT.withDescription("Plinko options require a Plinko offer")
                    .asRuntimeException();
            }
            PlinkoWager.selectedBoard(offer.getPlinkoBoard(), options);
            wager = Math.multiplyExact(wager, options.getBalls());
        }
        limits.requireWager(actor.operator(), offer.getGame(), actor.player(), wager);
        UUID round = rounds.open(actor, requestId, mode, baseBet, wager, encodedOptions, mineCount, spireRisk);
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
                if (isMines(stored.summary().getGame())) {
                    processMines(stored);
                }
                else {
                    finalizeRound(stored, resolve(stored, false));
                }
            }
        }
        catch (RuntimeException error) {
            LOG.warn("Round {} awaiting recovery", round, error);
        }
    }

    private void processMines(StoredRound stored) {
        if (stored.mines() == null) {
            RoundSummary summary = stored.summary();
            var open = OpenRequest.newBuilder()
                .setRoundId(summary.getId())
                .setBetMinor(summary.getWagerMinor())
                .setMineCount(summary.getMineCount())
                .setFingerprint(summary.getMathFingerprint())
                .setVariant(
                        summary.getGame().equals("spire") ? Mines.Variant.VARIANT_SPIRE : Mines.Variant.VARIANT_CASINO);
            if (summary.hasSpireRisk()) {
                open.setSpireRisk(summary.getSpireRisk());
            }
            var state = mines.open(open.build());
            verifyMines(stored, state);
            if (state.getRound().getStatus() != Mines.Status.STATUS_ACTIVE || state.getRound().getVersion() != 1
                    || state.getRound().getPicksCount() != 0) {
                throw new IllegalStateException("Mines engine did not open a fresh board");
            }
            rounds.openMines(stored.id(), state.toByteArray());
        }
        else if (stored.mines().getRound().getStatus() != Mines.Status.STATUS_ACTIVE) {
            var snapshot = stored.mines().getRound();
            finalizeRound(stored, new Outcome(false, snapshot.getPayoutMinor(), snapshot.toByteArray()));
        }
    }

    @Override
    public Round moveMines(PlayerIdentity actor, MoveRequest request) {
        UUID id = RoundHistoryService.requireId(request.getRoundId(), "valid Mines round ID required");
        transactions.executeWithoutResult(transaction -> {
            sessions.lockPlayer(actor);
            if (!sessions.isActive(actor)) {
                throw Status.UNAUTHENTICATED.withDescription("launch or session is invalid or expired")
                    .asRuntimeException();
            }
            // Authorize the round before locking it, then read its latest state under the
            // lock.
            history.find(actor.operator(), actor.player(), id);
            rounds.lockForSettlement(id);
            StoredRound stored = history.find(actor.operator(), actor.player(), id);
            if (!isMines(stored.summary().getGame()) || !stored.offer().equals(actor.offer())) {
                throw Status.FAILED_PRECONDITION.withDescription("round belongs to a different offer")
                    .asRuntimeException();
            }
            if (stored.summary().getStatus() != RoundStatus.ROUND_STATUS_PENDING) {
                return;
            }
            if (stored.mines() == null) {
                throw Status.FAILED_PRECONDITION.withDescription("Mines wager is still opening").asRuntimeException();
            }
            var previous = stored.mines().getRound();
            if (previous.getStatus() != Mines.Status.STATUS_ACTIVE || request.getVersion() != previous.getVersion()) {
                return;
            }
            var next = mines.apply(ApplyRequest.newBuilder()
                .setState(stored.mines())
                .setMove(request)
                .setFingerprint(stored.summary().getMathFingerprint())
                .build());
            verifyMines(stored, next);
            if (next.getMineMask() != stored.mines().getMineMask()
                    || next.getRound().getVersion() != previous.getVersion() + 1) {
                throw new IllegalStateException("Mines engine returned an inconsistent move");
            }
            rounds.saveMinesMove(id, next.toByteArray(), next.getRound().getStatus() != Mines.Status.STATUS_ACTIVE);
        });
        processPending(id);
        return history.read(history.find(actor.operator(), actor.player(), id));
    }

    private static void verifyMines(StoredRound stored, Mines.State state) {
        var snapshot = state.getRound();
        boolean spire = stored.summary().getGame().equals("spire");
        int columns = 3;
        if (spire && stored.summary().hasSpireRisk()) {
            columns = switch (stored.summary().getSpireRisk()) {
                case SPIRE_RISK_LOW -> 4;
                case SPIRE_RISK_MEDIUM -> 3;
                case SPIRE_RISK_HIGH -> 2;
                default -> throw new IllegalStateException("unsupported Spire risk");
            };
        }
        int totalMines = snapshot.getMineCount() * (spire ? 8 : 1);
        if (!state.hasRound() || !snapshot.getRoundId().equals(stored.summary().getId())
                || snapshot.getBetMinor() != stored.summary().getWagerMinor()
                || snapshot.getMineCount() != stored.summary().getMineCount()
                || snapshot.getVariant() != (spire ? Mines.Variant.VARIANT_SPIRE : Mines.Variant.VARIANT_CASINO)
                || snapshot.hasSpireRisk() != stored.summary().hasSpireRisk()
                || snapshot.getSpireRisk() != stored.summary().getSpireRisk()
                || Integer.bitCount(state.getMineMask()) != totalMines
                || Integer.toUnsignedLong(state.getMineMask()) >>> (spire ? 8 * columns : 25) != 0
                || snapshot.getPayoutMinor() < 0 || snapshot.getNextPayoutMinor() < 0) {
            throw new IllegalStateException("Mines state does not match the accepted wager");
        }
        if (spire) {
            if (snapshot.getPicksCount() > 8) {
                throw new IllegalStateException("too many Spire floors");
            }
            for (int row = 0; row < 8; row++) {
                if (Integer.bitCount((state.getMineMask() >>> (row * columns)) & ((1 << columns) - 1)) != snapshot
                    .getMineCount() || (row < snapshot.getPicksCount() && snapshot.getPicks(row) / columns != row)) {
                    throw new IllegalStateException("invalid Spire floor");
                }
            }
        }
        switch (snapshot.getStatus()) {
            case STATUS_ACTIVE -> {
                if (snapshot.getMineTilesCount() != 0) {
                    throw new IllegalStateException("active Mines state contains hidden tiles");
                }
            }
            case STATUS_BUST, STATUS_CASHED_OUT -> {
                if (snapshot.getMineTilesCount() != totalMines
                        || (snapshot.getStatus() == Mines.Status.STATUS_BUST && snapshot.getPayoutMinor() != 0)) {
                    throw new IllegalStateException("invalid final Mines state");
                }
            }
            default -> throw new IllegalStateException("unknown Mines status");
        }
    }

    private static boolean isMines(String game) {
        return game.equals("mines") || game.equals("spire");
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
        if (isMines(stored.summary().getGame())) {
            throw Status.FAILED_PRECONDITION.withDescription("Mines rounds settle through play").asRuntimeException();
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
                if (remoteBalance == null) {
                    balance = result.payout() > 0
                            ? wallet.credit(stored.operator(), stored.player(), stored.id(), result.payout())
                            : wallet.balance(stored.operator(), stored.player());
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
