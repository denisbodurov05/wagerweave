package com.wagerweave.backoffice.auth.security;

import com.wagerweave.backoffice.BackofficeApplication;
import com.wagerweave.backoffice.rgs.RgsStubServer;
import java.net.CookieManager;
import java.net.CookiePolicy;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.web.server.context.WebServerApplicationContext;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;

class StaffWritePermissionsHttpTests {

    private static final String PASSWORD = "backoffice-test-only";

    private static final String PASSWORD_HASH = new BCryptPasswordEncoder(4).encode(PASSWORD);

    private static final String OPERATOR = "/operators/567dc16d-f422-46cd-91a6-f62221a08342";

    private static final List<Write> WRITES = List.of(
            new Write(StaffPermissions.OPERATORS, "POST", "/operators", "{\"key\":\"sandbox\"}",
                    "{\"key\":\"sandbox\",\"seamlessWallet\":false,\"enabledOffers\":0}"),
            new Write(StaffPermissions.OPERATORS, "POST", OPERATOR + "/players/revoke-sessions",
                    "{\"playerReference\":\"qa-player\"}", "{\"revokedCount\":1}"),
            new Write(StaffPermissions.GAMES, "POST", "/planned-games", "{\"key\":\"roadmap\"}",
                    "{\"key\":\"roadmap\",\"title\":\"Roadmap\",\"family\":\"Arcade\"}"),
            new Write(StaffPermissions.GAMES, "POST", OPERATOR + "/offers", "{\"key\":\"qa\"}",
                    "{\"offer\":{\"key\":\"qa\"}}"),
            new Write(StaffPermissions.GAMES, "PUT", OPERATOR + "/offers/qa", "{\"enabled\":false}",
                    "{\"offer\":{\"key\":\"qa\",\"enabled\":false}}"),
            new Write(StaffPermissions.PROMOTIONS, "POST", OPERATOR + "/promotions", "{\"amountMinor\":100}",
                    "{\"amountMinor\":100,\"balanceAfterMinor\":\"10100\"}"),
            new Write(StaffPermissions.LIMITS, "PUT", OPERATOR + "/limits", "{\"maxWagerMinor\":100}",
                    "{\"maxWagerMinor\":100,\"blocked\":false,\"enabled\":true}"));

    @ParameterizedTest
    @ValueSource(strings = { StaffPermissions.OPERATORS, StaffPermissions.GAMES, StaffPermissions.PROMOTIONS,
            StaffPermissions.LIMITS })
    void eachWritePermissionAllowsItsOwnRoutesAndRequiresCsrf(String permission) throws Exception {
        var forwarded = new CopyOnWriteArrayList<Forwarded>();
        try (var upstream = new RgsStubServer(exchange -> {
            forwarded.add(new Forwarded(exchange.getRequestMethod(), exchange.getRequestURI().getPath(),
                    exchange.getRequestHeaders().getFirst("X-Backoffice-Staff")));
            var write = WRITES.stream()
                .filter(route -> ("/internal/operations" + route.path()).equals(exchange.getRequestURI().getPath())
                        && route.method().equals(exchange.getRequestMethod()))
                .findFirst()
                .orElseThrow();
            RgsStubServer.respond(exchange, 200, "application/json", write.response());
        });
                var context = new SpringApplicationBuilder(BackofficeApplication.class).run("--server.port=0",
                        "--server.address=127.0.0.1", "--spring.main.banner-mode=off", "--logging.level.root=ERROR",
                        "--backoffice.rgs.url=" + upstream.origin(), "--backoffice.rgs.token=" + RgsStubServer.TOKEN,
                        "--backoffice.staff.username=qa-staff", "--backoffice.staff.password-hash=" + PASSWORD_HASH,
                        "--backoffice.staff.permissions=" + permission);
                var http = HttpClient.newBuilder()
                    .cookieHandler(new CookieManager(null, CookiePolicy.ACCEPT_ALL))
                    .connectTimeout(Duration.ofSeconds(3))
                    .build()) {
            int port = ((WebServerApplicationContext) context).getWebServer().getPort();
            String api = "http://127.0.0.1:" + port + "/api/backoffice";
            var initial = csrf(http, api);
            var login = request(api + "/login").header(initial.header(), initial.value())
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(HttpRequest.BodyPublishers.ofString("username=qa-staff&password=" + PASSWORD))
                .build();
            assertThat(http.send(login, HttpResponse.BodyHandlers.discarding()).statusCode()).isEqualTo(204);
            var session = csrf(http, api);
            var permitted = WRITES.stream().filter(write -> write.permission().equals(permission)).toList();

            assertThat(status(http, api, permitted.getFirst(), null)).isEqualTo(403);
            for (var write : WRITES) {
                int expected = write.permission().equals(permission) ? 200 : 403;
                assertThat(status(http, api, write, session)).as(write.method() + " " + write.path())
                    .isEqualTo(expected);
            }

            String actor = Base64.getUrlEncoder()
                .withoutPadding()
                .encodeToString("qa-staff".getBytes(StandardCharsets.UTF_8));
            var expected = permitted.stream()
                .map(write -> new Forwarded(write.method(), "/internal/operations" + write.path(), actor))
                .toList();
            assertThat(forwarded).containsExactlyElementsOf(expected);
        }
    }

    private static int status(HttpClient http, String api, Write write, Csrf csrf) throws Exception {
        var request = request(api + write.path()).header("Content-Type", "application/json");
        if (csrf != null) {
            request.header(csrf.header(), csrf.value());
        }
        return http
            .send(request.method(write.method(), HttpRequest.BodyPublishers.ofString(write.body())).build(),
                    HttpResponse.BodyHandlers.discarding())
            .statusCode();
    }

    private static Csrf csrf(HttpClient http, String api) throws Exception {
        var response = http.send(request(api + "/csrf").GET().build(), HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).isEqualTo(200);
        var body = new JsonMapper().readTree(response.body());
        return new Csrf(body.get("headerName").asString(), body.get("token").asString());
    }

    private static HttpRequest.Builder request(String url) {
        return HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(5));
    }

    private record Write(String permission, String method, String path, String body, String response) {
    }

    private record Csrf(String header, String value) {
    }

    private record Forwarded(String method, String path, String staffActor) {
    }

}
