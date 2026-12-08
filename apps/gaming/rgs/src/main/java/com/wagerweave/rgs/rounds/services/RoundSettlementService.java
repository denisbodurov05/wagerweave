package com.wagerweave.rgs.rounds.services;

import cards.v1.Cards;
import com.wagerweave.rgs.audit.api.OperatorAudit;
import com.wagerweave.rgs.catalog.api.OfferCatalog;
import com.wagerweave.rgs.engine.api.CardsGateway;
import com.wagerweave.rgs.engine.api.MinesGateway;
import com.wagerweave.rgs.engine.api.PlinkoGateway;
import com.wagerweave.rgs.engine.api.ShellGateway;
import com.wagerweave.rgs.engine.api.TumbleGateway;
import com.wagerweave.rgs.engine.api.WheelGateway;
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
import java.util.Comparator;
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
import rgs.v1.Rgs.MoveShellRequest;
import rgs.v1.Rgs.Round;
import rgs.v1.Rgs.RoundStatus;
import rgs.v1.Rgs.RoundSummary;
import rgs.v1.Rgs.SpinRequest;
import shell.v1.Shell;
import tumble.v1.Tumble.GameMode;
import tumble.v1.Tumble.RoundInput;
import tumble.v1.Tumble.RoundResolution;
import tumble.v1.Tumble.SpinResponse;
import wheel.v1.Wheel;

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

    private final CardsGateway cards;

    private final WheelGateway wheel;

    private final ShellGateway shell;

    private final OperatorAudit audit;

    private final WagerLimits limits;

    RoundSettlementService(RoundWriteRepository rounds, TransactionTemplate transactions, RoundReadRepository history,
            PlayerSessions sessions, OfferCatalog offers, Wallet wallet, TumbleGateway engine, PlinkoGateway plinko,
            MinesGateway mines, CardsGateway cards, WheelGateway wheel, ShellGateway shell, OperatorAudit audit,
            WagerLimits limits) {
        this.rounds = rounds;
        this.transactions = transactions;
        this.history = history;
        this.sessions = sessions;
        this.offers = offers;
        this.wallet = wallet;
        this.engine = engine;
        this.plinko = plinko;
        this.mines = mines;
        this.cards = cards;
        this.wheel = wheel;
        this.shell = shell;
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
        var round = transactions.execute(transaction -> {
            UUID id = accept(actor, request, requestId);
            UUID claim = request.hasShellBallCount() ? rounds.claimAttempt(id).orElse(null) : null;
            return new AcceptedRound(id, claim);
        });
        processPending(round.id(), round.claim());
        return history.read(history.find(actor.operator(), actor.player(), round.id()));
    }

    private record AcceptedRound(UUID id, UUID claim) {
    }

    private UUID accept(PlayerIdentity actor, SpinRequest request, UUID requestId) {
        sessions.lockPlayer(actor);
        DropOptions options = request.hasPlinkoOptions() ? PlinkoWager.canonical(request.getPlinkoOptions()) : null;
        byte[] encodedOptions = options == null ? null : options.toByteArray();
        Integer mineCount = request.hasMineCount() ? request.getMineCount() : null;
        Integer spireRisk = request.hasSpireRisk() ? request.getSpireRiskValue() : null;
        Integer shellBallCount = request.hasShellBallCount() ? request.getShellBallCount() : null;
        var blackjackWagers = request.hasBlackjackWagers() ? canonicalBlackjackWagers(request) : null;
        byte[] encodedWagers = blackjackWagers == null ? null : blackjackWagers.toByteArray();
        Optional<Previous> previous = rounds.previous(actor, requestId);
        if (previous.isPresent()) {
            Previous saved = previous.get();
            if (!saved.offer().equals(actor.offer()) || saved.mode() != request.getModeValue()
                    || saved.bet() != request.getBaseBetMinor() || !Arrays.equals(saved.plinkoOptions(), encodedOptions)
                    || !Objects.equals(saved.mineCount(), mineCount) || !Objects.equals(saved.spireRisk(), spireRisk)
                    || !Arrays.equals(saved.blackjackWagers(), encodedWagers)
                    || !Objects.equals(saved.shellBallCount(), shellBallCount)) {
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
        var offer = offers.revision(actor.operator(), actor.offer(), actor.revision());
        long wager;
        if (blackjackWagers != null) {
            if (!offer.getGame().equals("blackjack")) {
                throw Status.INVALID_ARGUMENT.withDescription("Blackjack wagers require a Blackjack offer")
                    .asRuntimeException();
            }
            wager = 0;
            for (var bet : blackjackWagers.getBetsList()) {
                long price = lockWagerPrice(actor, mode, bet.getBetMinor());
                if (price != bet.getBetMinor()) {
                    throw new IllegalStateException("Blackjack seat price differs from the stake");
                }
                wager = Math.addExact(wager, price);
            }
        }
        else {
            wager = lockWagerPrice(actor, mode, baseBet);
        }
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
        if (offer.getGame().equals("shell") != (shellBallCount != null)
                || (shellBallCount != null && (shellBallCount < 1 || shellBallCount > 2))) {
            throw Status.INVALID_ARGUMENT.withDescription("provide one or two balls for a Shell offer")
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
        UUID round = rounds.open(actor, requestId, mode, baseBet, wager, encodedOptions, mineCount, spireRisk,
                encodedWagers, shellBallCount);
        if (!wallet.isSeamless(actor.operator())) {
            recordDebit(round, wallet.debit(actor.operator(), actor.player(), round, wager));
        }
        return round;
    }

    private long lockWagerPrice(PlayerIdentity actor, int mode, long stake) {
        return offers.lockWagerPrice(actor.operator(), actor.offer(), actor.revision(), mode, stake)
            .orElseThrow(() -> Status.FAILED_PRECONDITION.withDescription("wager is unavailable for this session")
                .asRuntimeException());
    }

    private static Cards.BlackjackWagers canonicalBlackjackWagers(SpinRequest request) {
        var wagers = request.getBlackjackWagers();
        if (wagers.getBetsCount() < 1 || wagers.getBetsCount() > 5) {
            throw Status.INVALID_ARGUMENT.withDescription("choose one to five Blackjack seats").asRuntimeException();
        }
        var ordered = wagers.getBetsList()
            .stream()
            .sorted(Comparator.comparingInt(Cards.BlackjackBet::getSeat))
            .toList();
        if (ordered.getFirst().getBetMinor() != request.getBaseBetMinor()) {
            throw Status.INVALID_ARGUMENT.withDescription("base stake must match the first Blackjack seat")
                .asRuntimeException();
        }
        var canonical = Cards.BlackjackWagers.newBuilder();
        int lastSeat = 0;
        for (var bet : ordered) {
            if (bet.getSeat() <= lastSeat || bet.getSeat() > 5 || bet.getBetMinor() <= 0) {
                throw Status.INVALID_ARGUMENT.withDescription("each Blackjack seat requires one positive wager")
                    .asRuntimeException();
            }
            canonical.addBets(Cards.BlackjackBet.newBuilder().setSeat(bet.getSeat()).setBetMinor(bet.getBetMinor()));
            lastSeat = bet.getSeat();
        }
        return canonical.build();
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
        processPending(round, null);
    }

    private void processPending(UUID round, UUID claim) {
        try {
            UUID operator = claim == null ? rounds.claimAttempt(round).orElse(null) : claim;
            if (operator == null) {
                return;
            }
            StoredRound stored = history.find(operator, null, round);
            if (stored.summary().getStatus() == RoundStatus.ROUND_STATUS_PENDING && stored.balance() == null) {
                confirmDebit(stored);
                stored = history.find(operator, null, round);
            }
            if (stored.summary().getStatus() == RoundStatus.ROUND_STATUS_PENDING) {
                if (isMines(stored.summary().getGame())) {
                    processMines(stored);
                }
                else if (CardsGateway.supports(stored.summary().getGame())) {
                    processCards(stored);
                }
                else if (stored.summary().getGame().equals("shell")) {
                    processShell(stored);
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
            StoredRound stored = lockPlayerRound(actor, id);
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

    private void processCards(StoredRound stored) {
        Cards.State state = stored.cards();
        if (state == null) {
            RoundSummary summary = stored.summary();
            var open = Cards.OpenRequest.newBuilder()
                .setRoundId(summary.getId())
                .setBetMinor(summary.getWagerMinor())
                .setGame(CardsGateway.game(summary.getGame()))
                .setFingerprint(summary.getMathFingerprint());
            if (summary.hasBlackjackWagers()) {
                open.setBlackjackWagers(summary.getBlackjackWagers());
            }
            state = cards.open(open.build());
            verifyCards(stored, state, 1);
            if (!rounds.openCards(stored.id(), state.toByteArray(), cardHandEnded(state))) {
                return;
            }
        }
        if (cardHandEnded(state)) {
            var snapshot = state.getRound();
            finalizeRound(stored, new Outcome(false, snapshot.getPayoutMinor(), snapshot.toByteArray()));
        }
    }

    @Override
    public Round moveCards(PlayerIdentity actor, Cards.MoveRequest request) {
        UUID id = RoundHistoryService.requireId(request.getRoundId(), "valid card round ID required");
        transactions.executeWithoutResult(transaction -> {
            StoredRound stored = lockPlayerRound(actor, id);
            if (!CardsGateway.supports(stored.summary().getGame()) || !stored.offer().equals(actor.offer())) {
                throw Status.FAILED_PRECONDITION.withDescription("round belongs to a different offer")
                    .asRuntimeException();
            }
            if (stored.summary().getStatus() != RoundStatus.ROUND_STATUS_PENDING) {
                return;
            }
            if (stored.cards() == null) {
                throw Status.FAILED_PRECONDITION.withDescription("card hand is still opening").asRuntimeException();
            }
            int version = stored.cards().getRound().getVersion();
            if (cardHandEnded(stored.cards()) || request.getVersion() != version) {
                return;
            }
            var next = cards.apply(Cards.ApplyRequest.newBuilder()
                .setState(stored.cards())
                .setMove(request)
                .setFingerprint(stored.summary().getMathFingerprint())
                .build());
            verifyCards(stored, next, version + 1);
            rounds.saveCardsMove(id, next.toByteArray(), cardHandEnded(next));
        });
        processPending(id);
        return history.read(history.find(actor.operator(), actor.player(), id));
    }

    private void processShell(StoredRound stored) {
        var state = stored.shell();
        if (state == null) {
            RoundSummary accepted = stored.summary();
            state = shell.open(Shell.OpenRequest.newBuilder()
                .setRoundId(accepted.getId())
                .setBetMinor(accepted.getWagerMinor())
                .setBallCount(accepted.getShellBallCount())
                .setMathFingerprint(accepted.getMathFingerprint())
                .build());
            verifyShellDraw(accepted, state);
            rounds.openShell(stored.id(), state.toByteArray());
            return;
        }
        if (state.hasOutcome()) {
            var outcome = state.getOutcome();
            finalizeRound(stored, new Outcome(false, outcome.getPayoutMinor(), outcome.toByteArray()));
        }
    }

    @Override
    public Round moveShell(PlayerIdentity actor, MoveShellRequest request) {
        UUID id = RoundHistoryService.requireId(request.getRoundId(), "valid Shell round ID required");
        int cup = request.getCup();
        if (!request.hasCup() || cup < 0 || cup > 2) {
            throw Status.INVALID_ARGUMENT.withDescription("choose one of the three cups").asRuntimeException();
        }
        UUID claim = transactions.execute(transaction -> {
            StoredRound stored = lockPlayerRound(actor, id);
            if (!stored.summary().getGame().equals("shell") || !stored.offer().equals(actor.offer())) {
                throw Status.FAILED_PRECONDITION.withDescription("round belongs to a different offer")
                    .asRuntimeException();
            }
            if (stored.summary().getStatus() != RoundStatus.ROUND_STATUS_PENDING) {
                return null;
            }
            var state = stored.shell();
            if (state == null) {
                throw Status.FAILED_PRECONDITION.withDescription("Shell round is still opening").asRuntimeException();
            }
            if (state.hasOutcome()) {
                return null;
            }
            var next = shell.pick(Shell.PickRequest.newBuilder().setState(state).setCup(cup).build());
            verifyShellPick(state, next, cup);
            rounds.saveShellPick(id, next.toByteArray());
            // Reserve settlement before the recovery worker can claim the new pick.
            return rounds.claimAttempt(id).orElse(null);
        });
        processPending(id, claim);
        return history.read(history.find(actor.operator(), actor.player(), id));
    }

    private static void verifyShellDraw(RoundSummary accepted, Shell.State state) {
        var balls = state.getBallCupsList();
        if (!accepted.getId().equals(state.getRoundId()) || accepted.getWagerMinor() != state.getBetMinor()
                || accepted.getShellBallCount() != state.getBallCount()
                || !accepted.getMathFingerprint().equals(state.getMathFingerprint()) || state.hasOutcome()
                || state.getHitPayoutMinor() <= 0 || state.getHitPayoutMinor() > state.getBetMinor() * 3
                || balls.size() != state.getBallCount() || balls.stream().anyMatch(cup -> cup < 0 || cup > 2)
                || balls.stream().distinct().count() != balls.size()) {
            throw new IllegalStateException("Shell draw does not match the accepted wager");
        }
    }

    private static void verifyShellPick(Shell.State state, Shell.State next, int cup) {
        var outcome = next.getOutcome();
        long payout = state.getBallCupsList().contains(cup) ? state.getHitPayoutMinor() : 0;
        if (!next.hasOutcome() || !next.toBuilder().clearOutcome().build().equals(state)
                || !outcome.getRoundId().equals(state.getRoundId()) || outcome.getBetMinor() != state.getBetMinor()
                || !outcome.getMathFingerprint().equals(state.getMathFingerprint()) || outcome.getPickedCup() != cup
                || !outcome.getBallCupsList().equals(state.getBallCupsList()) || outcome.getPayoutMinor() != payout) {
            throw new IllegalStateException("Shell outcome does not match the accepted pick");
        }
    }

    private StoredRound lockPlayerRound(PlayerIdentity actor, UUID id) {
        sessions.lockPlayer(actor);
        if (!sessions.isActive(actor)) {
            throw Status.UNAUTHENTICATED.withDescription("launch or session is invalid or expired")
                .asRuntimeException();
        }
        // Authorize before acquiring the row lock, then read the current round.
        history.find(actor.operator(), actor.player(), id);
        rounds.lockForSettlement(id);
        return history.find(actor.operator(), actor.player(), id);
    }

    private static boolean cardHandEnded(Cards.State state) {
        return state.getRound().getResult() != Cards.Result.RESULT_ACTIVE;
    }

    private static void verifyCards(StoredRound stored, Cards.State state, int expectedVersion) {
        var snapshot = state.getRound();
        var game = CardsGateway.game(stored.summary().getGame());
        if (!state.hasRound() || !snapshot.getRoundId().equals(stored.summary().getId())
                || snapshot.getBetMinor() != stored.summary().getWagerMinor() || snapshot.getGame() != game
                || snapshot.getVersion() != expectedVersion || snapshot.getPayoutMinor() < 0
                || snapshot.getResult() == Cards.Result.RESULT_UNSPECIFIED
                || snapshot.getResult() == Cards.Result.UNRECOGNIZED || snapshot.getCardsCount() == 0
                || !cardHandEnded(state) && snapshot.getPayoutMinor() != 0) {
            throw new IllegalStateException("card state does not match the accepted wager");
        }
        if (game == Cards.Game.GAME_BLACKJACK) {
            boolean ended = cardHandEnded(state);
            if (!snapshot.hasBlackjack() || snapshot.hasHilo() || state.hasDealerHoleCard() == ended
                    || (ended ? snapshot.getBlackjack().getDealerCardsCount() < 2
                            : snapshot.getBlackjack().getDealerCardsCount() != 1)
                    || state.getShoe().isEmpty() != ended) {
                throw new IllegalStateException("invalid Blackjack state");
            }
            verifyBlackjackHands(stored.summary(), snapshot, ended);
        }
        else if (!snapshot.hasHilo() || snapshot.hasBlackjack() || state.hasDealerHoleCard()
                || !state.getShoe().isEmpty()) {
            throw new IllegalStateException("invalid HiLo state");
        }
    }

    private static void verifyBlackjackHands(RoundSummary accepted, Cards.Snapshot snapshot, boolean ended) {
        var table = snapshot.getBlackjack();
        var requested = accepted.getBlackjackWagers().getBetsList();
        if (table.getHandsCount() == 0 && requested.isEmpty()) {
            return;
        }
        if (table.getHandsCount() != (requested.isEmpty() ? 1 : requested.size())) {
            throw new IllegalStateException("Blackjack seat count differs from the accepted wager");
        }
        long payout = 0;
        boolean activeSeat = false;
        for (int index = 0; index < table.getHandsCount(); index++) {
            var hand = table.getHands(index);
            int seat = requested.isEmpty() ? 3 : requested.get(index).getSeat();
            long stake = requested.isEmpty() ? accepted.getWagerMinor() : requested.get(index).getBetMinor();
            if (hand.getSeat() != seat || hand.getBetMinor() != stake || hand.getCardsCount() < 2
                    || hand.getPayoutMinor() < 0 || !ended && hand.getPayoutMinor() != 0
                    || ended && hand.getResult() == Cards.Result.RESULT_ACTIVE) {
                throw new IllegalStateException("invalid Blackjack hand");
            }
            payout = Math.addExact(payout, hand.getPayoutMinor());
            activeSeat |= seat == table.getActiveSeat() && hand.getResult() == Cards.Result.RESULT_ACTIVE
                    && hand.getTotal() < 21;
        }
        if (payout != snapshot.getPayoutMinor() || (ended ? table.getActiveSeat() != 0 : !activeSeat)
                || !table.getHands(0).getCardsList().equals(snapshot.getCardsList())) {
            throw new IllegalStateException("invalid Blackjack settlement totals or active seat");
        }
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
        if (isMines(stored.summary().getGame()) || CardsGateway.supports(stored.summary().getGame())
                || stored.summary().getGame().equals("shell")) {
            throw Status.FAILED_PRECONDITION.withDescription("interactive rounds settle through play")
                .asRuntimeException();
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
        if (accepted.getGame().equals("wheel")) {
            return resolveWheel(stored, voidRound);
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

    private Outcome resolveWheel(StoredRound stored, boolean voidRound) {
        RoundSummary accepted = stored.summary();
        var result = wheel.resolve(Wheel.ResolveRequest.newBuilder()
            .setRoundId(accepted.getId())
            .setBetMinor(accepted.getBaseBetMinor())
            .setMathFingerprint(accepted.getMathFingerprint())
            .setVoidRound(voidRound)
            .build());
        if (result.getVoided() && !result.hasOutcome()) {
            return new Outcome(true, 0, null);
        }
        var paytable = offers.revision(stored.operator(), stored.offer(), accepted.getOfferRevision())
            .getWheelPaytable();
        var spin = result.getOutcome();
        int sector = spin.getSectorIndex();
        boolean legacy = paytable.getMultipliersHundredthsCount() == 0;
        var multipliers = legacy ? paytable.getMultipliersList() : paytable.getMultipliersHundredthsList();
        if (result.getVoided() || !result.hasOutcome() || !spin.getRoundId().equals(accepted.getId())
                || !spin.getPaytable().equals(paytable) || spin.getBetMinor() != accepted.getBaseBetMinor()
                || sector < 0 || sector >= multipliers.size()) {
            throw new IllegalStateException("Wheel outcome does not match the accepted wager");
        }
        int scale = legacy ? 1 : 100;
        long numerator = Math.multiplyExact(accepted.getWagerMinor(), multipliers.get(sector));
        if (numerator % scale != 0 || spin.getPayoutMinor() != numerator / scale) {
            throw new IllegalStateException("Wheel payout does not match the selected sector");
        }
        return new Outcome(false, spin.getPayoutMinor(), spin.toByteArray());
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
