package com.wagerweave.backoffice.rgs.services;

import java.util.List;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.assertj.core.api.Assertions.assertThatNoException;

class RgsOperationsClientTests {

    private static final String TOKEN = "test-rgs-operations-token-with-url-safe-characters";

    @Test
    void acceptsHttpAndHttpsOriginsWithAValidCredential() {
        assertThatNoException().isThrownBy(() -> new RgsOperationsClient("http://127.0.0.1:9090", TOKEN));
        assertThatNoException().isThrownBy(() -> new RgsOperationsClient("https://rgs.example.test/", TOKEN));
    }

    @Test
    void rejectsEndpointsThatAreNotHttpOrigins() {
        for (String endpoint : List.of("ftp://rgs.example.test", "https://rgs.example.test/path",
                "https://rgs.example.test?query", "https://rgs.example.test#fragment",
                "https://user@rgs.example.test")) {
            assertThatIllegalArgumentException().isThrownBy(() -> new RgsOperationsClient(endpoint, TOKEN))
                .withMessageContaining("must be an HTTP or HTTPS origin");
        }
    }

    @Test
    void rejectsCredentialsOutsideTheAllowedLengthAndAlphabet() {
        for (String token : List.of("x".repeat(31), "x".repeat(129), TOKEN + "!")) {
            assertThatIllegalArgumentException()
                .isThrownBy(() -> new RgsOperationsClient("http://127.0.0.1:9090", token))
                .withMessageContaining("URL-safe token");
        }
    }

}
