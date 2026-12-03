package com.wagerweave.backoffice.rgs.services;

import com.wagerweave.backoffice.rgs.api.RgsOperations;
import java.net.URI;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;

@Service
class RgsOperationsClient implements RgsOperations {

    private static final Pattern TOKEN = Pattern.compile("[A-Za-z0-9_-]{32,128}");

    private final URI origin;

    private final RestClient client;

    RgsOperationsClient(@Value("${backoffice.rgs.url}") String url, @Value("${backoffice.rgs.token}") String token) {
        origin = URI.create(url);
        if (origin.getHost() == null || origin.getUserInfo() != null || origin.getRawQuery() != null
                || origin.getRawFragment() != null || !(origin.getPath().isEmpty() || "/".equals(origin.getPath()))
                || !("http".equals(origin.getScheme()) || "https".equals(origin.getScheme()))) {
            throw new IllegalArgumentException("BACKOFFICE_RGS_URL must be an HTTP or HTTPS origin");
        }
        if (!TOKEN.matcher(token).matches()) {
            throw new IllegalArgumentException("Set BACKOFFICE_RGS_TOKEN to a 32–128 character URL-safe token");
        }
        var http = HttpClient.newBuilder()
            .version(HttpClient.Version.HTTP_1_1)
            .connectTimeout(Duration.ofSeconds(2))
            .build();
        var factory = new JdkClientHttpRequestFactory(http);
        factory.setReadTimeout(Duration.ofSeconds(10));
        client = RestClient.builder()
            .requestFactory(factory)
            .defaultHeaders(headers -> headers.setBearerAuth(token))
            .build();
    }

    @Override
    public ResponseEntity<byte[]> read(String path, String query) {
        return exchange(client.get().uri(endpoint(path, query)));
    }

    @Override
    public ResponseEntity<byte[]> write(HttpMethod method, String path, byte[] body, String staff) {
        String actor = Base64.getUrlEncoder().withoutPadding().encodeToString(staff.getBytes(StandardCharsets.UTF_8));
        return exchange(client.method(method)
            .uri(endpoint(path, null))
            .header("X-Backoffice-Staff", actor)
            .contentType(MediaType.APPLICATION_JSON)
            .body(body));
    }

    @Override
    public boolean ready() {
        try {
            return read("/readyz", null).getStatusCode().is2xxSuccessful();
        }
        catch (ResponseStatusException error) {
            return false;
        }
    }

    private URI endpoint(String path, String query) {
        try {
            return origin.resolve("/internal/operations" + path + (query == null ? "" : "?" + query));
        }
        catch (IllegalArgumentException error) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid operation URL.", error);
        }
    }

    private ResponseEntity<byte[]> exchange(RestClient.RequestHeadersSpec<?> request) {
        try {
            return request.exchange((sent, received) -> {
                var status = received.getStatusCode();
                if (status.value() == 401 || status.is3xxRedirection()) {
                    throw unavailableResponse();
                }
                byte[] body = received.getBody().readAllBytes();
                if (body.length == 0) {
                    return ResponseEntity.status(status).build();
                }
                MediaType type = received.getHeaders().getContentType();
                if (!MediaType.APPLICATION_JSON.includes(type) && !MediaType.APPLICATION_PROBLEM_JSON.includes(type)) {
                    throw unavailableResponse();
                }
                return ResponseEntity.status(status).contentType(type).body(body);
            });
        }
        catch (RestClientException error) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "The RGS is unavailable.", error);
        }
    }

    private static ResponseStatusException unavailableResponse() {
        return new ResponseStatusException(HttpStatus.BAD_GATEWAY, "The RGS returned an unexpected response.");
    }

}
