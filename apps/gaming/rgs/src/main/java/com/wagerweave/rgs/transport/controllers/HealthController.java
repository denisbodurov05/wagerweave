package com.wagerweave.rgs.transport.controllers;

import com.wagerweave.rgs.engine.api.TumbleGateway;
import java.util.Map;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import tumble.v1.Tumble.HealthRequest;
import tumble.v1.Tumble.QuoteWagerRequest;

@RestController
class HealthController {

    private final TumbleGateway engine;

    private final ObjectProvider<JdbcClient> db;

    private final boolean demoEnabled;

    HealthController(TumbleGateway engine, ObjectProvider<JdbcClient> db,
            @Value("${rgs.demo.enabled}") boolean demoEnabled) {
        this.engine = engine;
        this.db = db;
        this.demoEnabled = !engine.sandbox() || demoEnabled;
    }

    @GetMapping("/healthz")
    ResponseEntity<Map<String, Object>> liveness() {
        return health(true);
    }

    @GetMapping("/readyz")
    ResponseEntity<Map<String, Object>> readiness() {
        try {
            if (engine.sandbox()) {
                db.getObject().sql("SELECT 1").query(Integer.class).single();
                engine.quote(QuoteWagerRequest.newBuilder().setBaseBetMinor(20).build());
                if (!demoEnabled) {
                    return health(true);
                }
            }
            var upstream = engine.health(HealthRequest.getDefaultInstance());
            return health(upstream.getOk() && upstream.getDemo());
        }
        catch (RuntimeException error) {
            return health(false);
        }
    }

    private ResponseEntity<Map<String, Object>> health(boolean ok) {
        return ResponseEntity.status(ok ? 200 : 503)
            .header("Cache-Control", "no-store")
            .body(Map.of("ok", ok, "demo", demoEnabled, "mode", engine.sandbox() ? "sandbox" : "demo"));
    }

}
