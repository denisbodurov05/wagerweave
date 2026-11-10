package com.wagerweave.rgs.transport.controllers;

import com.wagerweave.rgs.audit.api.OperatorAudit;
import com.wagerweave.rgs.auth.api.OperatorCredentials;
import com.wagerweave.rgs.auth.api.OperatorIdentity;
import com.wagerweave.rgs.catalog.api.OfferCatalog;
import com.wagerweave.rgs.rounds.api.RoundHistory;
import com.wagerweave.rgs.rounds.api.RoundSettlement;
import com.wagerweave.rgs.sessions.api.PlayerSessions;
import com.wagerweave.rgs.transport.config.RpcRoutes;
import com.wagerweave.rgs.transport.services.UnaryRpc;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import rgs.v1.Rgs.*;

@RestController
@RequestMapping(RpcRoutes.OPERATOR)
@ConditionalOnProperty(name = "rgs.mode", havingValue = "sandbox")
class OperatorController {

    private final OperatorCredentials credentials;

    private final OfferCatalog offers;

    private final PlayerSessions sessions;

    private final RoundHistory history;

    private final RoundSettlement settlement;

    private final OperatorAudit audit;

    private final UnaryRpc rpc;

    OperatorController(OperatorCredentials credentials, OfferCatalog offers, PlayerSessions sessions,
            RoundHistory history, RoundSettlement settlement, OperatorAudit audit, UnaryRpc rpc) {
        this.credentials = credentials;
        this.offers = offers;
        this.sessions = sessions;
        this.history = history;
        this.settlement = settlement;
        this.audit = audit;
        this.rpc = rpc;
    }

    @PostMapping("/ListOffers")
    ResponseEntity<byte[]> listOffers(HttpServletRequest http, @AuthenticationPrincipal OperatorIdentity operator) {
        return rpc.handle(http, ListOffersRequest.getDefaultInstance(),
                request -> ListOffersResponse.newBuilder().addAllOffers(offers.list(operator.id())).build());
    }

    @PostMapping("/PublishOffer")
    ResponseEntity<byte[]> publishOffer(HttpServletRequest http, @AuthenticationPrincipal OperatorIdentity operator) {
        return rpc.handle(http, PublishOfferRequest.getDefaultInstance(),
                request -> PublishOfferResponse.newBuilder().setOffer(offers.publish(operator.id(), request)).build());
    }

    @PostMapping("/SetOfferEnabled")
    ResponseEntity<byte[]> setOfferEnabled(HttpServletRequest http,
            @AuthenticationPrincipal OperatorIdentity operator) {
        return rpc.handle(http, SetOfferEnabledRequest.getDefaultInstance(),
                request -> SetOfferEnabledResponse.newBuilder()
                    .setOffer(offers.setEnabled(operator.id(), request.getKey(), request.getEnabled()))
                    .build());
    }

    @PostMapping("/Launch")
    ResponseEntity<byte[]> launch(HttpServletRequest http, @AuthenticationPrincipal OperatorIdentity operator) {
        return rpc.handle(http, LaunchRequest.getDefaultInstance(), request -> sessions.launch(operator.id(), request));
    }

    @PostMapping("/ListOperatorRounds")
    ResponseEntity<byte[]> listRounds(HttpServletRequest http, @AuthenticationPrincipal OperatorIdentity operator) {
        return rpc.handle(http, ListOperatorRoundsRequest.getDefaultInstance(), request -> {
            var page = history.list(operator.id(), null, request.getPlayerReference(), "", request.getBeforeRoundId(),
                    request.getLimit());
            return ListOperatorRoundsResponse.newBuilder()
                .addAllRounds(page.rounds())
                .setNextBeforeRoundId(page.nextCursor())
                .build();
        });
    }

    @PostMapping("/GetOperatorRound")
    ResponseEntity<byte[]> getRound(HttpServletRequest http, @AuthenticationPrincipal OperatorIdentity operator) {
        return rpc.handle(http, GetOperatorRoundRequest.getDefaultInstance(),
                request -> history.operatorRound(operator.id(), request.getRoundId()));
    }

    @PostMapping("/VoidRound")
    ResponseEntity<byte[]> voidRound(HttpServletRequest http, @AuthenticationPrincipal OperatorIdentity operator) {
        return rpc.handle(http, VoidRoundRequest.getDefaultInstance(),
                request -> VoidRoundResponse.newBuilder()
                    .setRound(settlement.voidRound(operator.id(), request.getRoundId(), request.getReason()))
                    .build());
    }

    @PostMapping("/RotateCredential")
    ResponseEntity<byte[]> rotateCredential(HttpServletRequest http,
            @AuthenticationPrincipal OperatorIdentity operator) {
        return rpc.handle(http, RotateCredentialRequest.getDefaultInstance(), request -> {
            credentials.rotate(operator, http.getHeader("Authorization"), request.getReplacementCredential());
            return RotateCredentialResponse.getDefaultInstance();
        });
    }

    @PostMapping("/RevokePlayerSessions")
    ResponseEntity<byte[]> revokePlayerSessions(HttpServletRequest http,
            @AuthenticationPrincipal OperatorIdentity operator) {
        return rpc.handle(http, RevokePlayerSessionsRequest.getDefaultInstance(),
                request -> RevokePlayerSessionsResponse.newBuilder()
                    .setRevokedCount(sessions.revokePlayerSessions(operator.id(), request.getPlayerReference()))
                    .build());
    }

    @PostMapping("/ListOperatorEvents")
    ResponseEntity<byte[]> listEvents(HttpServletRequest http, @AuthenticationPrincipal OperatorIdentity operator) {
        return rpc.handle(http, ListOperatorEventsRequest.getDefaultInstance(),
                request -> audit.list(operator.id(), request.getLimit(), request.getBeforeEventId()));
    }

}
