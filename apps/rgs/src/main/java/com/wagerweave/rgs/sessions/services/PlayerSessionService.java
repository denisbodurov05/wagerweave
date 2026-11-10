package com.wagerweave.rgs.sessions.services;

import com.wagerweave.rgs.ProtoTime;
import com.wagerweave.rgs.audit.api.OperatorAudit;
import com.wagerweave.rgs.Tokens;
import com.wagerweave.rgs.catalog.api.OfferCatalog;
import com.wagerweave.rgs.sessions.api.PlayerIdentity;
import com.wagerweave.rgs.sessions.api.PlayerSessions;
import com.wagerweave.rgs.sessions.repositories.PlayerSessionRepository;
import com.wagerweave.rgs.wallet.api.Wallet;
import io.grpc.Status;
import java.time.OffsetDateTime;
import java.util.Map;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import rgs.v1.Rgs.LaunchRequest;
import rgs.v1.Rgs.LaunchResponse;

@Service
@ConditionalOnProperty(name = "rgs.mode", havingValue = "sandbox")
class PlayerSessionService implements PlayerSessions {

    private static final Status INVALID_SESSION = Status.UNAUTHENTICATED
        .withDescription("launch or session is invalid or expired");

    private final PlayerSessionRepository sessions;

    private final OfferCatalog offers;

    private final Wallet wallet;

    private final OperatorAudit audit;

    private final TransactionTemplate transactions;

    PlayerSessionService(PlayerSessionRepository sessions, OfferCatalog offers, Wallet wallet, OperatorAudit audit,
            TransactionTemplate transactions) {
        this.sessions = sessions;
        this.offers = offers;
        this.wallet = wallet;
        this.audit = audit;
        this.transactions = transactions;
    }

    @Override
    public LaunchResponse launch(UUID operator, LaunchRequest request) {
        String reference = request.getPlayerReference();
        if (!OfferCatalog.validKey(request.getOfferKey()) || !PlayerSessions.validPlayerReference(reference)) {
            throw Status.INVALID_ARGUMENT.withDescription("offer key and player reference required")
                .asRuntimeException();
        }
        String token = Tokens.issue();
        OffsetDateTime expires = transactions.execute(transaction -> {
            var offer = offers.activeOffer(operator, request.getOfferKey())
                .orElseThrow(() -> Status.NOT_FOUND.withDescription("enabled offer not found").asRuntimeException());
            UUID player = sessions.findOrCreatePlayer(operator, reference);
            wallet.open(operator, player);
            return sessions.createLaunch(operator, player, offer, Tokens.digest(token));
        });
        return LaunchResponse.newBuilder().setLaunchToken(token).setExpiresAt(ProtoTime.from(expires)).build();
    }

    @Override
    public RedeemedSession redeem(String launchToken) {
        if (!Tokens.valid(launchToken)) {
            throw INVALID_SESSION.asRuntimeException();
        }
        String token = Tokens.issue();
        return transactions.execute(transaction -> {
            PlayerIdentity identity = sessions.redeem(Tokens.digest(launchToken), Tokens.digest(token))
                .orElseThrow(INVALID_SESSION::asRuntimeException);
            return new RedeemedSession(token, identity, wallet.balance(identity.operator(), identity.player()));
        });
    }

    @Override
    public PlayerIdentity authenticate(String authorization) {
        String token = Tokens.bearer(authorization);
        if (token == null) {
            throw Status.UNAUTHENTICATED.withDescription("player session required").asRuntimeException();
        }
        return sessions.findActive(Tokens.digest(token)).orElseThrow(INVALID_SESSION::asRuntimeException);
    }

    @Override
    public void end(PlayerIdentity identity) {
        transactions.executeWithoutResult(transaction -> {
            lockPlayer(identity);
            sessions.end(identity);
        });
    }

    @Override
    public int revokePlayerSessions(UUID operator, String playerReference) {
        if (!PlayerSessions.validPlayerReference(playerReference)) {
            throw Status.INVALID_ARGUMENT.withDescription("valid player reference required").asRuntimeException();
        }
        return transactions.execute(transaction -> {
            UUID player = sessions.lockPlayerByReference(operator, playerReference)
                .orElseThrow(() -> Status.NOT_FOUND.withDescription("player not found").asRuntimeException());
            int count = sessions.revokePlayerSessions(operator, player);
            if (count > 0) {
                audit.record(operator, "player.sessions_revoked", player, Map.of("revokedCount", count));
            }
            return count;
        });
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void lockPlayer(PlayerIdentity identity) {
        sessions.lockPlayer(identity.operator(), identity.player());
    }

    @Override
    public boolean isActive(PlayerIdentity identity) {
        return sessions.isActive(identity);
    }

}
