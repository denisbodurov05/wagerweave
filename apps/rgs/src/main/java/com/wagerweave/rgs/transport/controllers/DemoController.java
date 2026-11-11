package com.wagerweave.rgs.transport.controllers;

import com.wagerweave.rgs.engine.api.MinesGateway;
import com.wagerweave.rgs.engine.api.PlinkoGateway;
import com.wagerweave.rgs.engine.api.TumbleGateway;
import com.wagerweave.rgs.transport.config.RpcRoutes;
import com.wagerweave.rgs.transport.services.UnaryRpc;
import jakarta.servlet.http.HttpServletRequest;
import mines.v1.Mines.GetRoundRequest;
import mines.v1.Mines.MoveRequest;
import mines.v1.Mines.StartRequest;
import mines.v1.Mines.Variant;
import io.grpc.Status;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;
import plinko.v1.Plinko.DropRequest;
import plinko.v1.Plinko.GetBoardRequest;
import tumble.v1.Tumble.HealthRequest;
import tumble.v1.Tumble.SpinRequest;

@RestController
class DemoController {

    private final TumbleGateway engine;

    private final PlinkoGateway plinko;

    private final MinesGateway mines;

    private final UnaryRpc rpc;

    DemoController(TumbleGateway engine, PlinkoGateway plinko, MinesGateway mines, UnaryRpc rpc) {
        this.engine = engine;
        this.plinko = plinko;
        this.mines = mines;
        this.rpc = rpc;
    }

    @PostMapping(RpcRoutes.DEMO + "/Health")
    ResponseEntity<byte[]> health(HttpServletRequest http) {
        return engine.sandbox() ? rpc.unimplemented(http)
                : rpc.handle(http, HealthRequest.getDefaultInstance(), engine::health);
    }

    @PostMapping(RpcRoutes.DEMO + "/Spin")
    ResponseEntity<byte[]> spin(HttpServletRequest http) {
        return engine.sandbox() ? rpc.unimplemented(http)
                : rpc.handle(http, SpinRequest.getDefaultInstance(), engine::spin);
    }

    @PostMapping(RpcRoutes.PLINKO_DEMO + "/GetBoard")
    ResponseEntity<byte[]> plinkoBoard(HttpServletRequest http) {
        return engine.sandbox() ? rpc.unimplemented(http)
                : rpc.handle(http, GetBoardRequest.getDefaultInstance(), request -> plinko.board());
    }

    @PostMapping(RpcRoutes.PLINKO_DEMO + "/Drop")
    ResponseEntity<byte[]> plinkoDrop(HttpServletRequest http) {
        return engine.sandbox() ? rpc.unimplemented(http)
                : rpc.handle(http, DropRequest.getDefaultInstance(), plinko::drop);
    }

    @PostMapping(RpcRoutes.MINES_DEMO + "/Start")
    ResponseEntity<byte[]> minesStart(HttpServletRequest http) {
        return engine.sandbox() ? rpc.unimplemented(http) : rpc.handle(http, StartRequest.getDefaultInstance(),
                request -> startMines(request, Variant.VARIANT_CASINO));
    }

    @PostMapping(RpcRoutes.MINES_DEMO + "/Move")
    ResponseEntity<byte[]> minesMove(HttpServletRequest http) {
        return engine.sandbox() ? rpc.unimplemented(http) : rpc.handle(http, MoveRequest.getDefaultInstance(),
                request -> mines.move(request, Variant.VARIANT_CASINO));
    }

    @PostMapping(RpcRoutes.MINES_DEMO + "/GetRound")
    ResponseEntity<byte[]> minesRound(HttpServletRequest http) {
        return engine.sandbox() ? rpc.unimplemented(http) : rpc.handle(http, GetRoundRequest.getDefaultInstance(),
                request -> mines.round(request, Variant.VARIANT_CASINO));
    }

    @PostMapping(RpcRoutes.SPIRE_DEMO + "/Start")
    ResponseEntity<byte[]> spireStart(HttpServletRequest http) {
        return engine.sandbox() ? rpc.unimplemented(http) : rpc.handle(http, StartRequest.getDefaultInstance(),
                request -> startMines(request, Variant.VARIANT_SPIRE));
    }

    @PostMapping(RpcRoutes.SPIRE_DEMO + "/Move")
    ResponseEntity<byte[]> spireMove(HttpServletRequest http) {
        return engine.sandbox() ? rpc.unimplemented(http) : rpc.handle(http, MoveRequest.getDefaultInstance(),
                request -> mines.move(request, Variant.VARIANT_SPIRE));
    }

    @PostMapping(RpcRoutes.SPIRE_DEMO + "/GetRound")
    ResponseEntity<byte[]> spireRound(HttpServletRequest http) {
        return engine.sandbox() ? rpc.unimplemented(http) : rpc.handle(http, GetRoundRequest.getDefaultInstance(),
                request -> mines.round(request, Variant.VARIANT_SPIRE));
    }

    private mines.v1.Mines.StartResponse startMines(StartRequest request, Variant variant) {
        if (request.getVariant() != variant)
            throw Status.INVALID_ARGUMENT.withDescription("Request belongs to a different game").asRuntimeException();
        return mines.start(request);
    }

    @PostMapping({ RpcRoutes.DEMO + "/{method}", RpcRoutes.PLINKO_DEMO + "/{method}",
            RpcRoutes.MINES_DEMO + "/{method}", RpcRoutes.SPIRE_DEMO + "/{method}", RpcRoutes.OPERATOR + "/{method}",
            RpcRoutes.PLAYER + "/{method}" })
    ResponseEntity<byte[]> unknownRpc(HttpServletRequest http) {
        return rpc.unimplemented(http);
    }

}
