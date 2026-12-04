package com.wagerweave.rgs.engine.services;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
class BlackjackEngine extends CardEngineClient {

    BlackjackEngine(@Value("${BLACKJACK_ENGINE_URL:}") String url, @Value("${BLACKJACK_ENGINE_TOKEN:}") String token,
            @Value("${rgs.mode}") String mode) {
        super("BLACKJACK", url, token, mode, 9096);
    }

}
