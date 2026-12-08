package com.wagerweave.backoffice.rgs.services;

import com.wagerweave.backoffice.rgs.RgsStubServer;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;

class RgsOperationsClientHttpTests {

    @Test
    void encodesScopedQueryValuesAndSendsAnInternalBearerCredential() throws Exception {
        var query = new AtomicReference<String>();
        var bearer = new AtomicReference<String>();
        try (var upstream = new RgsStubServer(exchange -> {
            query.set(exchange.getRequestURI().getRawQuery());
            bearer.set(exchange.getRequestHeaders().getFirst("Authorization"));
            RgsStubServer.respond(exchange, 200, "application/json", "{\"rows\":[]}");
        })) {
            var client = client(upstream);

            var page = client.read("/operators/{operator}/players?search={search}", JsonNode.class, "operator-a",
                    "guest+qa #2");

            assertThat(page.get("rows").isArray()).isTrue();
            assertThat(query.get()).isEqualTo("search=guest%2Bqa%20%232");
            assertThat(bearer.get()).isEqualTo("Bearer " + RgsStubServer.TOKEN);
        }
    }

    @Test
    void propagatesAnUpstreamValidationProblem() throws Exception {
        try (var upstream = new RgsStubServer(exchange -> RgsStubServer.respond(exchange, 400,
                "application/problem+json", "{\"detail\":\"Unknown game.\"}"))) {
            assertThatExceptionOfType(ResponseStatusException.class)
                .isThrownBy(() -> client(upstream).read("/games", JsonNode.class))
                .satisfies(error -> {
                    assertThat(error.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(error.getReason()).isEqualTo("Unknown game.");
                });
        }
    }

    @Test
    void mapsUnexpectedUpstreamResponsesToBadGateway() throws Exception {
        assertBadGateway(401, "application/json", "{}");
        assertBadGateway(302, "application/json", "");
        assertBadGateway(204, "application/json", "");
        assertBadGateway(200, "application/json", "not-json");
    }

    @Test
    void reportsAnUnavailableRgsAndMarksTheGatewayUnready() throws Exception {
        try (var upstream = new RgsStubServer(exchange -> exchange.close())) {
            var client = client(upstream);

            assertThatExceptionOfType(ResponseStatusException.class)
                .isThrownBy(() -> client.read("/games", JsonNode.class))
                .satisfies(error -> assertThat(error.getStatusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE));
            assertThat(client.ready()).isFalse();
        }
    }

    private static void assertBadGateway(int status, String type, String body) throws Exception {
        try (var upstream = new RgsStubServer(exchange -> {
            if (status == 302) {
                exchange.getResponseHeaders().set("Location", "/internal/operations/elsewhere");
            }
            RgsStubServer.respond(exchange, status, type, body);
        })) {
            assertThatExceptionOfType(ResponseStatusException.class)
                .isThrownBy(() -> client(upstream).read("/games", JsonNode.class))
                .satisfies(error -> assertThat(error.getStatusCode()).isEqualTo(HttpStatus.BAD_GATEWAY));
        }
    }

    private static RgsOperationsClient client(RgsStubServer upstream) {
        return new RgsOperationsClient(upstream.origin(), RgsStubServer.TOKEN);
    }

}
