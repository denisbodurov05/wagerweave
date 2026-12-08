package com.wagerweave.rgs.catalog.services;

import cards.v1.Cards;
import com.wagerweave.rgs.audit.api.OperatorAudit;
import com.wagerweave.rgs.catalog.api.OfferCatalog;
import com.wagerweave.rgs.catalog.repositories.OfferRepository;
import com.wagerweave.rgs.engine.api.CardsGateway;
import com.wagerweave.rgs.engine.api.MinesGateway;
import com.wagerweave.rgs.engine.api.PlinkoGateway;
import com.wagerweave.rgs.engine.api.ShellGateway;
import com.wagerweave.rgs.engine.api.TumbleGateway;
import com.wagerweave.rgs.engine.api.WheelGateway;
import io.grpc.Status;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import plinko.v1.Plinko.Board;
import plinko.v1.Plinko.QuoteRequest;
import rgs.v1.Rgs.Offer;
import rgs.v1.Rgs.PublishOfferRequest;
import rgs.v1.Rgs.WagerOption;
import shell.v1.Shell;
import tumble.v1.Tumble.GameMode;
import tumble.v1.Tumble.QuoteWagerRequest;
import tumble.v1.Tumble.QuoteWagerResponse;
import wheel.v1.Wheel;
import wheel.v1.Wheel.Paytable;

@Service
@ConditionalOnProperty(name = "rgs.mode", havingValue = "sandbox")
class OfferService implements OfferCatalog {

    private final OfferRepository offers;

    private final TransactionTemplate transactions;

    private final TumbleGateway engine;

    private final PlinkoGateway plinko;

    private final MinesGateway minesEngine;

    private final CardsGateway cards;

    private final WheelGateway wheel;

    private final ShellGateway shell;

    private final OperatorAudit audit;

    OfferService(OfferRepository offers, TransactionTemplate transactions, TumbleGateway engine, PlinkoGateway plinko,
            MinesGateway mines, CardsGateway cards, WheelGateway wheel, ShellGateway shell, OperatorAudit audit) {
        this.offers = offers;
        this.transactions = transactions;
        this.engine = engine;
        this.plinko = plinko;
        this.minesEngine = mines;
        this.cards = cards;
        this.wheel = wheel;
        this.shell = shell;
        this.audit = audit;
    }

    @Override
    public List<Offer> list(UUID operator) {
        return offers.list(operator);
    }

    @Override
    public Offer revision(UUID operator, UUID id, int revision) {
        return offers.revision(operator, id, revision);
    }

    @Override
    public Offer publish(UUID operator, PublishOfferRequest request, String staff) {
        String title = request.getTitle().strip();
        String game = request.getGame().isEmpty() ? "tumble" : request.getGame();
        boolean plinkoOffer = game.equals("plinko");
        boolean minesOffer = game.equals("mines") || game.equals("spire");
        boolean cardOffer = CardsGateway.supports(game);
        boolean wheelOffer = game.equals("wheel");
        boolean shellOffer = game.equals("shell");
        boolean tumbleOffer = game.equals("tumble");
        List<Long> bets = request.getBaseBetsMinorList().stream().distinct().sorted().toList();
        List<Integer> modes = request.getModesValueList().stream().distinct().sorted().toList();
        if ((!tumbleOffer && !plinkoOffer && !minesOffer && !cardOffer && !wheelOffer && !shellOffer)
                || !OfferCatalog.validKey(request.getKey()) || !OfferCatalog.validKey(request.getSkin())
                || title.isEmpty() || title.getBytes(StandardCharsets.UTF_8).length > 100 || bets.isEmpty()
                || bets.size() > (plinkoOffer || minesOffer ? 91 : 6) || bets.size() != request.getBaseBetsMinorCount()
                || modes.isEmpty() || modes.size() != request.getModesCount()
                || modes.getFirst() != GameMode.GAME_MODE_NORMAL_VALUE || modes.getLast() > (tumbleOffer
                        ? GameMode.GAME_MODE_FEATURE_BUY_VALUE : GameMode.GAME_MODE_NORMAL_VALUE)) {
            throw Status.INVALID_ARGUMENT
                .withDescription("provide an offer key, title, skin, distinct stakes, and modes including normal")
                .asRuntimeException();
        }
        String skinVersion = offers.latestSkinVersion(game, request.getSkin())
            .orElseThrow(() -> Status.INVALID_ARGUMENT.withDescription("unknown skin for game").asRuntimeException());

        List<WagerOption> wagers = new ArrayList<>();
        String version = "";
        String fingerprint = "";
        Board board = null;
        Paytable paytable = null;
        for (long bet : bets) {
            for (int mode : modes) {
                QuoteWagerResponse quote;
                if (plinkoOffer) {
                    Board quoted = plinko
                        .quote(QuoteRequest.newBuilder().setBetMinor(bet).setMathFingerprint(fingerprint).build());
                    if (quoted.getRows() == 0 || quoted.getRows() > 32
                            || quoted.getMultipliersHundredthsCount() != quoted.getRows() + 1
                            || (board != null && !board.equals(quoted))) {
                        throw Status.UNAVAILABLE.withDescription("engine returned an inconsistent board")
                            .asRuntimeException();
                    }
                    board = quoted;
                    quote = QuoteWagerResponse.newBuilder()
                        .setWagerMinor(bet)
                        .setMathVersion(board.getMathVersion())
                        .setMathFingerprint(board.getMathFingerprint())
                        .build();
                }
                else if (wheelOffer) {
                    Paytable quoted = wheel.quote(
                            Wheel.QuoteRequest.newBuilder().setBetMinor(bet).setMathFingerprint(fingerprint).build());
                    boolean legacy = quoted.getMultipliersHundredthsCount() == 0;
                    var multipliers = legacy ? quoted.getMultipliersList() : quoted.getMultipliersHundredthsList();
                    int scale = legacy ? 1 : 100;
                    if (multipliers.size() != 25 || (!legacy && quoted.getMultipliersCount() != 0)
                            || !quoted.getStakesMinorList().contains(bet)
                            || multipliers.stream()
                                .anyMatch(
                                        value -> value < 0 || value > 10 * scale || (bet % scale * value) % scale != 0)
                            || multipliers.stream().mapToInt(Integer::intValue).sum() != 24 * scale
                            || (paytable != null && !paytable.equals(quoted))) {
                        throw Status.UNAVAILABLE.withDescription("engine returned an inconsistent wheel paytable")
                            .asRuntimeException();
                    }
                    paytable = quoted;
                    quote = QuoteWagerResponse.newBuilder()
                        .setWagerMinor(bet)
                        .setMathVersion(paytable.getMathVersion())
                        .setMathFingerprint(paytable.getMathFingerprint())
                        .build();
                }
                else if (shellOffer) {
                    var quoted = shell.quote(
                            Shell.QuoteRequest.newBuilder().setBetMinor(bet).setMathFingerprint(fingerprint).build());
                    quote = QuoteWagerResponse.newBuilder()
                        .setWagerMinor(bet)
                        .setMathVersion(quoted.getMathVersion())
                        .setMathFingerprint(quoted.getMathFingerprint())
                        .build();
                }
                else if (minesOffer) {
                    var quoted = minesEngine.quote(mines.v1.Mines.QuoteRequest.newBuilder()
                        .setBetMinor(bet)
                        .setVariant(game.equals("spire") ? mines.v1.Mines.Variant.VARIANT_SPIRE
                                : mines.v1.Mines.Variant.VARIANT_CASINO)
                        .build());
                    quote = QuoteWagerResponse.newBuilder()
                        .setWagerMinor(bet)
                        .setMathVersion(quoted.getVersion())
                        .setMathFingerprint(quoted.getFingerprint())
                        .build();
                }
                else if (cardOffer) {
                    var quoted = cards.quote(
                            Cards.QuoteRequest.newBuilder().setBetMinor(bet).setGame(CardsGateway.game(game)).build());
                    quote = QuoteWagerResponse.newBuilder()
                        .setWagerMinor(bet)
                        .setMathVersion(quoted.getVersion())
                        .setMathFingerprint(quoted.getFingerprint())
                        .build();
                }
                else {
                    quote = engine.quote(QuoteWagerRequest.newBuilder()
                        .setModeValue(mode)
                        .setBaseBetMinor(bet)
                        .setMathFingerprint(fingerprint)
                        .build());
                }
                if (quote.getWagerMinor() <= 0 || quote.getMathFingerprint().length() != 64
                        || quote.getMathVersion().isEmpty()
                        || (!fingerprint.isEmpty() && (!fingerprint.equals(quote.getMathFingerprint())
                                || !version.equals(quote.getMathVersion())))) {
                    throw Status.UNAVAILABLE.withDescription("engine returned an inconsistent quote")
                        .asRuntimeException();
                }
                version = quote.getMathVersion();
                fingerprint = quote.getMathFingerprint();
                wagers.add(WagerOption.newBuilder()
                    .setModeValue(mode)
                    .setBaseBetMinor(bet)
                    .setWagerMinor(quote.getWagerMinor())
                    .build());
            }
        }

        String mathVersion = version;
        String mathFingerprint = fingerprint;
        Board publishedBoard = board;
        Paytable publishedPaytable = paytable;
        Revision revision = transactions.execute(transaction -> {
            Revision next = offers.publish(operator, request.getKey(), title, game, request.getSkin(), skinVersion,
                    mathVersion, mathFingerprint, publishedBoard, publishedPaytable, wagers);
            audit.record(operator, "offer.published", next.id(), staff.isEmpty() ? Map.of("revision", next.number())
                    : Map.of("revision", next.number(), "staff", staff));
            return next;
        });
        return revision(operator, revision.id(), revision.number());
    }

    @Override
    public Offer setEnabled(UUID operator, String key, boolean enabled, String staff) {
        Revision revision = transactions.execute(transaction -> {
            Revision active = offers.setEnabled(operator, key, enabled)
                .orElseThrow(() -> Status.NOT_FOUND.withDescription("offer not found").asRuntimeException());
            audit.record(operator, "offer.availability", active.id(),
                    staff.isEmpty() ? Map.of("enabled", enabled) : Map.of("enabled", enabled, "staff", staff));
            return active;
        });
        return revision(operator, revision.id(), revision.number());
    }

    @Override
    public Optional<Revision> activeOffer(UUID operator, String key) {
        return offers.activeOffer(operator, key);
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public Optional<Long> lockWagerPrice(UUID operator, UUID offer, int revision, int mode, long baseBet) {
        return offers.lockWagerPrice(operator, offer, revision, mode, baseBet);
    }

}
