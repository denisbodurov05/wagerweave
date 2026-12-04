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
import org.springframework.http.ProblemDetail;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.server.ResponseStatusException;

@Service
class RgsOperationsClient implements RgsOperations {

    private static final Pattern TOKEN = Pattern.compile("[A-Za-z0-9_-]{32,128}");

    private static final String OPERATIONS = "/internal/operations";

    private final RestClient client;

    RgsOperationsClient(@Value("${backoffice.rgs.url}") String url, @Value("${backoffice.rgs.token}") String token) {
        URI origin = URI.create(url);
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
            .baseUrl(origin.toString())
            .requestFactory(factory)
            .defaultHeaders(headers -> headers.setBearerAuth(token))
            .build();
    }

    @Override
    public <T> T read(String route, Class<T> responseType, Object... variables) {
        return exchange(client.get().uri(OPERATIONS + route, variables), responseType);
    }

    @Override
    public <T> T write(HttpMethod method, String route, Object body, String staff, Class<T> responseType,
            Object... variables) {
        String actor = Base64.getUrlEncoder().withoutPadding().encodeToString(staff.getBytes(StandardCharsets.UTF_8));
        return exchange(client.method(method)
            .uri(OPERATIONS + route, variables)
            .header("X-Backoffice-Staff", actor)
            .contentType(MediaType.APPLICATION_JSON)
            .body(body), responseType);
    }

    @Override
    public boolean ready() {
        try {
            return read("/readyz", Health.class).ok();
        }
        catch (ResponseStatusException error) {
            return false;
        }
    }

    private <T> T exchange(RestClient.RequestHeadersSpec<?> request, Class<T> responseType) {
        try {
            T response = request.retrieve()
                .onStatus(status -> status.value() == 401 || status.is3xxRedirection(), (sent, received) -> {
                    throw unavailableResponse();
                })
                .body(responseType);
            if (response == null) {
                throw unavailableResponse();
            }
            return response;
        }
        catch (RestClientResponseException error) {
            throw new ResponseStatusException(error.getStatusCode(), detail(error));
        }
        catch (ResourceAccessException error) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "The RGS is unavailable.", error);
        }
        catch (RestClientException error) {
            throw unavailableResponse();
        }
    }

    private static String detail(RestClientResponseException error) {
        var headers = error.getResponseHeaders();
        if (headers != null && MediaType.APPLICATION_PROBLEM_JSON.includes(headers.getContentType())) {
            try {
                var problem = error.getResponseBodyAs(ProblemDetail.class);
                return problem == null ? null : problem.getDetail();
            }
            catch (RestClientException | IllegalStateException ignored) {
                return null;
            }
        }
        return null;
    }

    private static ResponseStatusException unavailableResponse() {
        return new ResponseStatusException(HttpStatus.BAD_GATEWAY, "The RGS returned an unexpected response.");
    }

    private record Health(boolean ok) {
    }

}
