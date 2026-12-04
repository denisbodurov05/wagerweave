package com.wagerweave.rgs.engine.services;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
class HiLoEngine extends CardEngineClient {

    HiLoEngine(@Value("${HILO_ENGINE_URL:}") String url, @Value("${HILO_ENGINE_TOKEN:}") String token,
            @Value("${rgs.mode}") String mode) {
        super("HILO", url, token, mode, 9097);
    }

}
