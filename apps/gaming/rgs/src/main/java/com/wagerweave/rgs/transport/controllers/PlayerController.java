package com.wagerweave.rgs.transport.controllers;

import com.wagerweave.rgs.ProtoTime;
import com.wagerweave.rgs.catalog.api.OfferCatalog;
import com.wagerweave.rgs.rounds.api.RoundHistory;
import com.wagerweave.rgs.rounds.api.RoundSettlement;
import com.wagerweave.rgs.sessions.api.PlayerIdentity;
import com.wagerweave.rgs.sessions.api.PlayerSessions;
import com.wagerweave.rgs.transport.config.RpcRoutes;
import com.wagerweave.rgs.transport.services.UnaryRpc;
import com.wagerweave.rgs.wallet.api.Wallet;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import rgs.v1.Rgs.*;

@RestController
@RequestMapping(RpcRoutes.PLAYER)
@ConditionalOnProperty(name = "rgs.mode", havingValue = "sandbox")
class PlayerController {

    private final PlayerSessions sessions;

    private final OfferCatalog offers;

    private final RoundHistory history;

    private final RoundSettlement settlement;

    private final Wallet wallet;

    private final UnaryRpc rpc;

    PlayerController(PlayerSessions sessions, OfferCatalog offers, RoundHistory history, RoundSettlement settlement,
            Wallet wallet, UnaryRpc rpc) {
        this.sessions = sessions;
        this.offers = offers;
        this.history = history;
        this.settlement = settlement;
        this.wallet = wallet;
        this.rpc = rpc;
    }

    @PostMapping(RpcRoutes.REDEEM)
    ResponseEntity<byte[]> redeem(HttpServletRequest http) {
        return rpc.handle(http, RedeemLaunchRequest.getDefaultInstance(), request -> {
            var redeemed = sessions.redeem(request.getLaunchToken());
            return RedeemLaunchResponse.newBuilder()
                .setSessionToken(redeemed.token())
                .setSession(view(redeemed.identity(), redeemed.balance()))
                .build();
        });
    }

    @PostMapping("/GetSession")
    ResponseEntity<byte[]> getSession(HttpServletRequest http, @AuthenticationPrincipal PlayerIdentity player) {
        return rpc.handle(http, GetSessionRequest.getDefaultInstance(),
                request -> GetSessionResponse.newBuilder()
                    .setSession(view(player, wallet.balance(player.operator(), player.player())))
                    .build());
    }

    @PostMapping("/Spin")
    ResponseEntity<byte[]> spin(HttpServletRequest http, @AuthenticationPrincipal PlayerIdentity player) {
        return rpc.handle(http, SpinRequest.getDefaultInstance(),
                request -> SpinResponse.newBuilder().setRound(settlement.spin(player, request)).build());
    }

    @PostMapping("/MoveMines")
    ResponseEntity<byte[]> moveMines(HttpServletRequest http, @AuthenticationPrincipal PlayerIdentity player) {
        return rpc.handle(http, MoveMinesRequest.getDefaultInstance(),
                request -> MoveMinesResponse.newBuilder()
                    .setRound(settlement.moveMines(player, request.getMove()))
                    .build());
    }

    @PostMapping("/MoveCards")
    ResponseEntity<byte[]> moveCards(HttpServletRequest http, @AuthenticationPrincipal PlayerIdentity player) {
        return rpc.handle(http, MoveCardsRequest.getDefaultInstance(),
                request -> MoveCardsResponse.newBuilder()
                    .setRound(settlement.moveCards(player, request.getMove()))
                    .build());
    }

    @PostMapping("/MoveShell")
    ResponseEntity<byte[]> moveShell(HttpServletRequest http, @AuthenticationPrincipal PlayerIdentity player) {
        return rpc.handle(http, MoveShellRequest.getDefaultInstance(),
                request -> MoveShellResponse.newBuilder().setRound(settlement.moveShell(player, request)).build());
    }

    @PostMapping("/ListRounds")
    ResponseEntity<byte[]> listRounds(HttpServletRequest http, @AuthenticationPrincipal PlayerIdentity player) {
        return rpc.handle(http, ListRoundsRequest.getDefaultInstance(), request -> {
            String game = offers.revision(player.operator(), player.offer(), player.revision()).getGame();
            var page = history.list(player.operator(), player.player(), "", game, request.getBeforeRoundId(),
                    request.getLimit());
            return ListRoundsResponse.newBuilder()
                .addAllRounds(page.rounds())
                .setNextBeforeRoundId(page.nextCursor())
                .build();
        });
    }

    @PostMapping("/GetRound")
    ResponseEntity<byte[]> getRound(HttpServletRequest http, @AuthenticationPrincipal PlayerIdentity player) {
        return rpc.handle(http, GetRoundRequest.getDefaultInstance(),
                request -> GetRoundResponse.newBuilder()
                    .setRound(history.get(player.operator(), player.player(), request.getRoundId()))
                    .build());
    }

    @PostMapping("/EndSession")
    ResponseEntity<byte[]> endSession(HttpServletRequest http, @AuthenticationPrincipal PlayerIdentity player) {
        return rpc.handle(http, EndSessionRequest.getDefaultInstance(), request -> {
            sessions.end(player);
            return EndSessionResponse.getDefaultInstance();
        });
    }

    private Session view(PlayerIdentity player, long balance) {
        Session.Builder session = Session.newBuilder()
            .setOffer(offers.revision(player.operator(), player.offer(), player.revision()))
            .setBalanceMinor(balance)
            .setExpiresAt(ProtoTime.from(player.expiresAt()));
        RoundSummary pending = history.pending(player);
        if (pending != null) {
            session.setPendingRound(pending);
        }
        return session.build();
    }

}
