package com.wagerweave.rgs.transport.controllers;

import cards.v1.Cards;
import com.wagerweave.rgs.engine.api.CardsGateway;
import com.wagerweave.rgs.engine.api.MinesGateway;
import com.wagerweave.rgs.engine.api.PlinkoGateway;
import com.wagerweave.rgs.engine.api.TumbleGateway;
import com.wagerweave.rgs.engine.api.WheelGateway;
import com.wagerweave.rgs.transport.config.RpcRoutes;
import com.wagerweave.rgs.transport.services.UnaryRpc;
import io.grpc.Status;
import jakarta.servlet.http.HttpServletRequest;
import mines.v1.Mines.GetRoundRequest;
import mines.v1.Mines.MoveRequest;
import mines.v1.Mines.StartRequest;
import mines.v1.Mines.Variant;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;
import plinko.v1.Plinko.DropRequest;
import plinko.v1.Plinko.GetBoardRequest;
import tumble.v1.Tumble.HealthRequest;
import tumble.v1.Tumble.SpinRequest;
import wheel.v1.Wheel;
import wheel.v1.Wheel.GetPaytableRequest;

@RestController
class DemoController {

    private final TumbleGateway engine;

    private final PlinkoGateway plinko;

    private final WheelGateway wheel;

    private final MinesGateway mines;

    private final CardsGateway cards;

    private final UnaryRpc rpc;

    private final boolean demoEnabled;

    DemoController(TumbleGateway engine, PlinkoGateway plinko, WheelGateway wheel, MinesGateway mines,
            CardsGateway cards, UnaryRpc rpc, @Value("${rgs.demo.enabled}") boolean demoEnabled) {
        this.engine = engine;
        this.plinko = plinko;
        this.wheel = wheel;
        this.mines = mines;
        this.cards = cards;
        this.rpc = rpc;
        this.demoEnabled = !engine.sandbox() || demoEnabled;
    }

    @PostMapping(RpcRoutes.DEMO + "/Health")
    ResponseEntity<byte[]> health(HttpServletRequest http) {
        return demoEnabled ? rpc.handle(http, HealthRequest.getDefaultInstance(), engine::health)
                : rpc.unimplemented(http);
    }

    @PostMapping(RpcRoutes.DEMO + "/Spin")
    ResponseEntity<byte[]> spin(HttpServletRequest http) {
        return demoEnabled ? rpc.handle(http, SpinRequest.getDefaultInstance(), engine::spin) : rpc.unimplemented(http);
    }

    @PostMapping(RpcRoutes.PLINKO_DEMO + "/GetBoard")
    ResponseEntity<byte[]> plinkoBoard(HttpServletRequest http) {
        return demoEnabled ? rpc.handle(http, GetBoardRequest.getDefaultInstance(), request -> plinko.board())
                : rpc.unimplemented(http);
    }

    @PostMapping(RpcRoutes.PLINKO_DEMO + "/Drop")
    ResponseEntity<byte[]> plinkoDrop(HttpServletRequest http) {
        return demoEnabled ? rpc.handle(http, DropRequest.getDefaultInstance(), plinko::drop) : rpc.unimplemented(http);
    }

    @PostMapping(RpcRoutes.WHEEL_DEMO + "/GetPaytable")
    ResponseEntity<byte[]> wheelPaytable(HttpServletRequest http) {
        return demoEnabled ? rpc.handle(http, GetPaytableRequest.getDefaultInstance(), request -> wheel.paytable())
                : rpc.unimplemented(http);
    }

    @PostMapping(RpcRoutes.WHEEL_DEMO + "/Spin")
    ResponseEntity<byte[]> wheelSpin(HttpServletRequest http) {
        return demoEnabled ? rpc.handle(http, Wheel.SpinRequest.getDefaultInstance(), wheel::spin)
                : rpc.unimplemented(http);
    }

    @PostMapping(RpcRoutes.MINES_DEMO + "/Start")
    ResponseEntity<byte[]> minesStart(HttpServletRequest http) {
        return demoEnabled ? rpc.handle(http, StartRequest.getDefaultInstance(),
                request -> startMines(request, Variant.VARIANT_CASINO)) : rpc.unimplemented(http);
    }

    @PostMapping(RpcRoutes.MINES_DEMO + "/Move")
    ResponseEntity<byte[]> minesMove(HttpServletRequest http) {
        return demoEnabled ? rpc.handle(http, MoveRequest.getDefaultInstance(),
                request -> mines.move(request, Variant.VARIANT_CASINO)) : rpc.unimplemented(http);
    }

    @PostMapping(RpcRoutes.MINES_DEMO + "/GetRound")
    ResponseEntity<byte[]> minesRound(HttpServletRequest http) {
        return demoEnabled ? rpc.handle(http, GetRoundRequest.getDefaultInstance(),
                request -> mines.round(request, Variant.VARIANT_CASINO)) : rpc.unimplemented(http);
    }

    @PostMapping(RpcRoutes.SPIRE_DEMO + "/Start")
    ResponseEntity<byte[]> spireStart(HttpServletRequest http) {
        return demoEnabled ? rpc.handle(http, StartRequest.getDefaultInstance(),
                request -> startMines(request, Variant.VARIANT_SPIRE)) : rpc.unimplemented(http);
    }

    @PostMapping(RpcRoutes.SPIRE_DEMO + "/Move")
    ResponseEntity<byte[]> spireMove(HttpServletRequest http) {
        return demoEnabled ? rpc.handle(http, MoveRequest.getDefaultInstance(),
                request -> mines.move(request, Variant.VARIANT_SPIRE)) : rpc.unimplemented(http);
    }

    @PostMapping(RpcRoutes.SPIRE_DEMO + "/GetRound")
    ResponseEntity<byte[]> spireRound(HttpServletRequest http) {
        return demoEnabled ? rpc.handle(http, GetRoundRequest.getDefaultInstance(),
                request -> mines.round(request, Variant.VARIANT_SPIRE)) : rpc.unimplemented(http);
    }

    private mines.v1.Mines.StartResponse startMines(StartRequest request, Variant variant) {
        if (request.getVariant() != variant)
            throw Status.INVALID_ARGUMENT.withDescription("Request belongs to a different game").asRuntimeException();
        return mines.start(request);
    }

    @PostMapping({ RpcRoutes.CARDS_DEMO + "/Start", RpcRoutes.BLACKJACK_DEMO + "/Start",
            RpcRoutes.HILO_DEMO + "/Start" })
    ResponseEntity<byte[]> cardStart(HttpServletRequest http) {
        return demoEnabled ? rpc.handle(http, Cards.StartRequest.getDefaultInstance(), request -> {
            var game = cardsDemoGame(http);
            if (game != Cards.Game.GAME_UNSPECIFIED && game != request.getGame()) {
                throw Status.INVALID_ARGUMENT.withDescription("Request belongs to a different game")
                    .asRuntimeException();
            }
            return cards.start(request);
        }) : rpc.unimplemented(http);
    }

    @PostMapping({ RpcRoutes.CARDS_DEMO + "/Move", RpcRoutes.BLACKJACK_DEMO + "/Move", RpcRoutes.HILO_DEMO + "/Move" })
    ResponseEntity<byte[]> cardMove(HttpServletRequest http) {
        return demoEnabled ? rpc.handle(http, Cards.MoveRequest.getDefaultInstance(),
                request -> cards.move(request, cardsDemoGame(http))) : rpc.unimplemented(http);
    }

    @PostMapping({ RpcRoutes.CARDS_DEMO + "/GetRound", RpcRoutes.BLACKJACK_DEMO + "/GetRound",
            RpcRoutes.HILO_DEMO + "/GetRound" })
    ResponseEntity<byte[]> cardRound(HttpServletRequest http) {
        return demoEnabled ? rpc.handle(http, Cards.GetRoundRequest.getDefaultInstance(),
                request -> cards.round(request, cardsDemoGame(http))) : rpc.unimplemented(http);
    }

    private static Cards.Game cardsDemoGame(HttpServletRequest http) {
        String path = http.getRequestURI().substring(http.getContextPath().length());
        if (path.startsWith(RpcRoutes.BLACKJACK_DEMO + "/")) {
            return Cards.Game.GAME_BLACKJACK;
        }
        if (path.startsWith(RpcRoutes.HILO_DEMO + "/")) {
            return Cards.Game.GAME_HILO;
        }
        return Cards.Game.GAME_UNSPECIFIED;
    }

    @PostMapping({ RpcRoutes.DEMO + "/{method}", RpcRoutes.PLINKO_DEMO + "/{method}",
            RpcRoutes.WHEEL_DEMO + "/{method}", RpcRoutes.MINES_DEMO + "/{method}", RpcRoutes.SPIRE_DEMO + "/{method}",
            RpcRoutes.OPERATOR + "/{method}", RpcRoutes.PLAYER + "/{method}", RpcRoutes.CARDS_DEMO + "/{method}",
            RpcRoutes.BLACKJACK_DEMO + "/{method}", RpcRoutes.HILO_DEMO + "/{method}" })
    ResponseEntity<byte[]> unknownRpc(HttpServletRequest http) {
        return rpc.unimplemented(http);
    }

}
