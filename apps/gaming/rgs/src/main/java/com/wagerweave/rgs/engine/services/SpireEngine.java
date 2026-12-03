package com.wagerweave.rgs.engine.services;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
class SpireEngine extends RevealEngineClient {

    SpireEngine(@Value("${SPIRE_ENGINE_URL:}") String url, @Value("${SPIRE_ENGINE_TOKEN:}") String token,
            @Value("${rgs.mode}") String mode) {
        super("SPIRE", url, token, mode, 9094);
    }

}
