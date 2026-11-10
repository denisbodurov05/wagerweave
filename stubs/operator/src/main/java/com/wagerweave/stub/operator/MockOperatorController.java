package com.wagerweave.stub.operator;

import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.util.UriComponentsBuilder;

@RestController
class MockOperatorController {

    private static final Logger LOG = LoggerFactory.getLogger(MockOperatorController.class);

    private final WalletStub wallet;

    private final RestClient rgs;

    private final String gameUrl;

    private final String operatorKey;

    private final String walletToken;

    private final boolean walletLosesResponse;

    MockOperatorController(WalletStub wallet, @Value("${mock.rgs-url}") String rgsUrl,
            @Value("${mock.game-url}") String gameUrl, @Value("${mock.rgs-key}") String operatorKey,
            @Value("${mock.wallet-token}") String walletToken,
            @Value("${mock.wallet-lose-response}") boolean walletLosesResponse) {
        this.wallet = wallet;
        var requestFactory = new JdkClientHttpRequestFactory(HttpClient.newBuilder()
            .version(HttpClient.Version.HTTP_1_1)
            .connectTimeout(Duration.ofSeconds(2))
            .build());
        requestFactory.setReadTimeout(Duration.ofSeconds(5));
        this.rgs = RestClient.builder().baseUrl(rgsUrl).requestFactory(requestFactory).build();
        this.gameUrl = gameUrl;
        this.operatorKey = operatorKey;
        this.walletToken = walletToken;
        this.walletLosesResponse = walletLosesResponse;
    }

    @PostMapping("/launches")
    ResponseEntity<LaunchResponse> launch(@RequestBody LaunchRequest request) {
        if (operatorKey.isBlank()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Set an RGS operator key");
        }
        if (request.offerKey() == null || request.offerKey().isBlank() || request.playerReference() == null
                || request.playerReference().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Supply offerKey and playerReference");
        }
        try {
            var issued = rgs.post()
                .uri("/rpc/rgs.v1.OperatorService/Launch")
                .contentType(MediaType.APPLICATION_JSON)
                .header("Connect-Protocol-Version", "1")
                .headers(headers -> headers.setBearerAuth(operatorKey))
                .body(request)
                .retrieve()
                .body(RgsLaunchResponse.class);
            if (issued == null || issued.launchToken() == null
                    || !issued.launchToken().matches("[A-Za-z0-9_-]{32,128}")) {
                throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "RGS returned no valid launch token");
            }
            String url = UriComponentsBuilder.fromUriString(gameUrl)
                .fragment("launch=" + issued.launchToken())
                .build()
                .toUriString();
            return ResponseEntity.ok().header("Cache-Control", "no-store").body(new LaunchResponse(url));
        }
        catch (RestClientResponseException error) {
            LOG.warn("RGS launch returned HTTP {}", error.getStatusCode().value());
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "RGS could not issue the launch");
        }
        catch (RestClientException error) {
            LOG.warn("RGS launch request failed with {}", error.getMostSpecificCause().getClass().getSimpleName());
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "RGS could not issue the launch");
        }
    }

    @GetMapping("/wallet/players/{playerReference}/balance")
    WalletStub.BalanceResponse playerBalance(@PathVariable String playerReference,
            @RequestHeader(name = "Authorization", defaultValue = "") String authorization) {
        return balance(playerReference, authorization);
    }

    @GetMapping("/wallet/balance")
    WalletStub.BalanceResponse balance(@RequestParam String playerReference,
            @RequestHeader(name = "Authorization", defaultValue = "") String authorization) {
        requireWalletToken(authorization);
        return wallet.balance(playerReference);
    }

    @GetMapping("/wallet/transactions/{transactionId}")
    WalletStub.TransactionResponse transaction(@PathVariable String transactionId,
            @RequestHeader(name = "Authorization", defaultValue = "") String authorization) {
        requireWalletToken(authorization);
        return wallet.find(transactionId);
    }

    @PostMapping("/wallet/transactions")
    ResponseEntity<WalletStub.TransactionResponse> transact(@RequestBody WalletStub.TransactionRequest request,
            @RequestHeader(name = "Authorization", defaultValue = "") String authorization,
            @RequestHeader(name = "X-Mock-Lose-Response", defaultValue = "false") boolean loseResponse) {
        requireWalletToken(authorization);
        var write = wallet.apply(request);
        if ((loseResponse || walletLosesResponse) && write.created()
                && write.result().status() == WalletStub.TransactionStatus.APPLIED) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).build();
        }
        return ResponseEntity.ok(write.result());
    }

    private void requireWalletToken(String authorization) {
        if (!walletToken.isBlank() && !MessageDigest.isEqual(("Bearer " + walletToken).getBytes(StandardCharsets.UTF_8),
                authorization.getBytes(StandardCharsets.UTF_8))) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid wallet credential");
        }
    }

    record LaunchRequest(String offerKey, String playerReference) {
    }

    record LaunchResponse(String launchUrl) {
    }

    private record RgsLaunchResponse(String launchToken) {
    }

}
