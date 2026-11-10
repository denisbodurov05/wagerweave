package com.wagerweave.rgs.catalog.services;

import com.wagerweave.rgs.audit.api.OperatorAudit;
import com.wagerweave.rgs.catalog.api.OfferCatalog;
import com.wagerweave.rgs.catalog.repositories.OfferRepository;
import com.wagerweave.rgs.engine.api.TumbleGateway;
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
import rgs.v1.Rgs.Offer;
import rgs.v1.Rgs.PublishOfferRequest;
import rgs.v1.Rgs.WagerOption;
import tumble.v1.Tumble.GameMode;
import tumble.v1.Tumble.QuoteWagerRequest;
import tumble.v1.Tumble.QuoteWagerResponse;

@Service
@ConditionalOnProperty(name = "rgs.mode", havingValue = "sandbox")
class OfferService implements OfferCatalog {

    private final OfferRepository offers;

    private final TransactionTemplate transactions;

    private final TumbleGateway engine;

    private final OperatorAudit audit;

    OfferService(OfferRepository offers, TransactionTemplate transactions, TumbleGateway engine, OperatorAudit audit) {
        this.offers = offers;
        this.transactions = transactions;
        this.engine = engine;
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
    public Offer publish(UUID operator, PublishOfferRequest request) {
        String title = request.getTitle().strip();
        List<Long> bets = request.getBaseBetsMinorList().stream().distinct().sorted().toList();
        List<Integer> modes = request.getModesValueList().stream().distinct().sorted().toList();
        if (!OfferCatalog.validKey(request.getKey()) || !OfferCatalog.validKey(request.getSkin()) || title.isEmpty()
                || title.getBytes(StandardCharsets.UTF_8).length > 100 || bets.isEmpty() || bets.size() > 6
                || bets.size() != request.getBaseBetsMinorCount() || modes.isEmpty()
                || modes.size() != request.getModesCount() || modes.getFirst() != GameMode.GAME_MODE_NORMAL_VALUE
                || modes.getLast() > GameMode.GAME_MODE_FEATURE_BUY_VALUE) {
            throw Status.INVALID_ARGUMENT
                .withDescription("provide an offer key, title, skin, distinct stakes, and modes including normal")
                .asRuntimeException();
        }
        String skinVersion = offers.latestSkinVersion(request.getSkin())
            .orElseThrow(() -> Status.INVALID_ARGUMENT.withDescription("unknown Tumble skin").asRuntimeException());

        List<WagerOption> wagers = new ArrayList<>();
        String version = "";
        String fingerprint = "";
        for (long bet : bets) {
            for (int mode : modes) {
                QuoteWagerResponse quote = engine.quote(QuoteWagerRequest.newBuilder()
                    .setModeValue(mode)
                    .setBaseBetMinor(bet)
                    .setMathFingerprint(fingerprint)
                    .build());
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
        Revision revision = transactions.execute(transaction -> {
            Revision next = offers.publish(operator, request.getKey(), title, request.getSkin(), skinVersion,
                    mathVersion, mathFingerprint, wagers);
            audit.record(operator, "offer.published", next.id(), Map.of("revision", next.number()));
            return next;
        });
        return revision(operator, revision.id(), revision.number());
    }

    @Override
    public Offer setEnabled(UUID operator, String key, boolean enabled) {
        Revision revision = transactions.execute(transaction -> {
            Revision active = offers.setEnabled(operator, key, enabled)
                .orElseThrow(() -> Status.NOT_FOUND.withDescription("offer not found").asRuntimeException());
            audit.record(operator, "offer.availability", active.id(), Map.of("enabled", enabled));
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
