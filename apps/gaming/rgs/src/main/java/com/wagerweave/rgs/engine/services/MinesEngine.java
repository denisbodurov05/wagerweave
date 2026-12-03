package com.wagerweave.rgs.engine.services;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
class MinesEngine extends RevealEngineClient {

    MinesEngine(@Value("${MINES_ENGINE_URL:}") String url, @Value("${MINES_ENGINE_TOKEN:}") String token,
            @Value("${rgs.mode}") String mode) {
        super("MINES", url, token, mode, 9093);
    }

}
