package com.wagerweave.rgs.transport.controllers;

import com.wagerweave.rgs.engine.api.PlinkoGateway;
import com.wagerweave.rgs.engine.api.TumbleGateway;
import com.wagerweave.rgs.transport.config.RpcRoutes;
import com.wagerweave.rgs.transport.services.UnaryRpc;
import jakarta.servlet.http.HttpServletRequest;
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

    private final UnaryRpc rpc;

    DemoController(TumbleGateway engine, PlinkoGateway plinko, UnaryRpc rpc) {
        this.engine = engine;
        this.plinko = plinko;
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

    @PostMapping({ RpcRoutes.DEMO + "/{method}", RpcRoutes.PLINKO_DEMO + "/{method}", RpcRoutes.OPERATOR + "/{method}",
            RpcRoutes.PLAYER + "/{method}" })
    ResponseEntity<byte[]> unknownRpc(HttpServletRequest http) {
        return rpc.unimplemented(http);
    }

}
