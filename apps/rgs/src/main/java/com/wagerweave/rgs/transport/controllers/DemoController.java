package com.wagerweave.rgs.transport.controllers;

import com.wagerweave.rgs.engine.api.TumbleGateway;
import com.wagerweave.rgs.transport.config.RpcRoutes;
import com.wagerweave.rgs.transport.services.UnaryRpc;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;
import tumble.v1.Tumble.HealthRequest;
import tumble.v1.Tumble.SpinRequest;

@RestController
class DemoController {

    private final TumbleGateway engine;

    private final UnaryRpc rpc;

    DemoController(TumbleGateway engine, UnaryRpc rpc) {
        this.engine = engine;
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

    @PostMapping({ RpcRoutes.DEMO + "/{method}", RpcRoutes.OPERATOR + "/{method}", RpcRoutes.PLAYER + "/{method}" })
    ResponseEntity<byte[]> unknownRpc(HttpServletRequest http) {
        return rpc.unimplemented(http);
    }

}
