package com.wagerweave.backoffice.operations.controllers;

import com.wagerweave.backoffice.rgs.api.RgsOperations;
import java.util.Map;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class HealthController {

    private final RgsOperations rgs;

    HealthController(RgsOperations rgs) {
        this.rgs = rgs;
    }

    @GetMapping("/healthz")
    ResponseEntity<Map<String, Boolean>> liveness() {
        return health(true);
    }

    @GetMapping("/readyz")
    ResponseEntity<Map<String, Boolean>> readiness() {
        return health(rgs.ready());
    }

    private static ResponseEntity<Map<String, Boolean>> health(boolean ok) {
        return ResponseEntity.status(ok ? 200 : 503).cacheControl(CacheControl.noStore()).body(Map.of("ok", ok));
    }

}
