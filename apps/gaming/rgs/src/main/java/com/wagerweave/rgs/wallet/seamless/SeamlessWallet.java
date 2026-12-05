package com.wagerweave.rgs.wallet.seamless;

import com.wagerweave.rgs.ProtoTime;
import com.wagerweave.rgs.Tokens;
import com.wagerweave.rgs.wallet.api.Wallet.Debit;
import com.wagerweave.rgs.wallet.enums.WalletEntryKind;
import io.grpc.Status;
import java.net.URI;
import java.net.http.HttpClient;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import rgs.v1.Rgs.WalletEntry;

@Service
@ConditionalOnProperty(name = "rgs.mode", havingValue = "sandbox")
public class SeamlessWallet {

    private static final String CURRENCY = "USD";

    private final JdbcClient db;

    private final RestClient client;

    SeamlessWallet(JdbcClient db, @Value("${RGS_SEAMLESS_WALLET_URL:}") String url,
            @Value("${RGS_SEAMLESS_WALLET_TOKEN:}") String token) {
        this.db = db;
        if (url.isBlank() && token.isBlank()) {
            this.client = null;
            return;
        }
        URI uri = URI.create(url);
        if (uri.getHost() == null || uri.getUserInfo() != null || uri.getRawQuery() != null
                || uri.getRawFragment() != null || !("http".equals(uri.getScheme()) || "https".equals(uri.getScheme()))
                || !Tokens.valid(token)) {
            throw new IllegalArgumentException("Set a valid RGS_SEAMLESS_WALLET_URL and RGS_SEAMLESS_WALLET_TOKEN");
        }
        var http = HttpClient.newBuilder()
            .version(HttpClient.Version.HTTP_1_1)
            .connectTimeout(Duration.ofSeconds(1))
            .build();
        var factory = new JdkClientHttpRequestFactory(http);
        factory.setReadTimeout(Duration.ofSeconds(2));
        this.client = RestClient.builder()
            .baseUrl(url)
            .requestFactory(factory)
            .defaultHeaders(headers -> headers.setBearerAuth(token))
            .build();
    }

    public void requireConfigured() {
        if (client == null) {
            throw Status.UNAVAILABLE.withDescription("seamless wallet is not configured").asRuntimeException();
        }
    }

    public long balance(UUID operator, UUID player) {
        requireConfigured();
        String reference = reference(operator, player);
        BalanceResponse response;
        try {
            response = client.get()
                .uri("/wallet/balance?playerReference={reference}", reference)
                .retrieve()
                .body(BalanceResponse.class);
        }
        catch (RestClientException error) {
            throw unavailable();
        }
        if (response == null || !reference.equals(response.playerReference()) || !CURRENCY.equals(response.currency())
                || response.balanceMinor() == null || response.balanceMinor() < 0) {
            throw unavailable();
        }
        return response.balanceMinor();
    }

    @Transactional(propagation = Propagation.NEVER)
    public Debit apply(UUID operator, UUID player, UUID round, WalletEntryKind kind, long amount) {
        String operation = switch (kind) {
            case DEBIT -> "DEBIT";
            case CREDIT -> "CREDIT";
            case ROLLBACK -> "REFUND";
            case OPENING, PROMOTION -> throw new IllegalArgumentException("Invalid seamless round transaction");
        };
        db.sql("""
                INSERT INTO rgs.seamless_wallet_operations (round_id, kind, amount_minor)
                VALUES (?, ?, ?) ON CONFLICT (round_id, kind) DO NOTHING
                """).params(round, kind.key(), amount).update();
        var saved = operation(round, kind);
        if (saved.amount() != amount) {
            throw new IllegalStateException("Seamless wallet operation changed amount");
        }
        if (saved.applied() == null) {
            requireConfigured();
            var request = new TransactionRequest(round + ":" + kind.key(), round.toString(),
                    reference(operator, player), CURRENCY, operation, Math.abs(amount));
            var result = send(request, kind);
            db.sql("""
                    UPDATE rgs.seamless_wallet_operations SET applied = ?, balance_after_minor = ?
                    WHERE round_id = ? AND kind = ? AND applied IS NULL
                    """).params(result.applied(), result.balance(), round, kind.key()).update();
            saved = operation(round, kind);
        }
        return new Debit(saved.applied(), saved.balance());
    }

    public List<WalletEntry> entries(UUID operator, UUID round) {
        return db.sql("""
                SELECT w.kind, w.amount_minor, w.balance_after_minor, w.created_at
                FROM rgs.seamless_wallet_operations w JOIN rgs.rounds r ON r.id = w.round_id
                WHERE r.operator_id = ? AND w.round_id = ? AND w.applied
                ORDER BY (w.kind <> 'debit')
                """)
            .params(operator, round)
            .query((rs, n) -> WalletEntry.newBuilder()
                .setReference(round + ":" + rs.getString("kind"))
                .setKind(rs.getString("kind"))
                .setAmountMinor(rs.getLong("amount_minor"))
                .setBalanceAfterMinor(rs.getLong("balance_after_minor"))
                .setCreatedAt(ProtoTime.from(rs.getObject("created_at", OffsetDateTime.class)))
                .build())
            .list();
    }

    private String reference(UUID operator, UUID player) {
        return db.sql("SELECT external_reference FROM rgs.players WHERE operator_id = ? AND id = ?")
            .params(operator, player)
            .query(String.class)
            .single();
    }

    private Operation operation(UUID round, WalletEntryKind kind) {
        return db.sql("""
                SELECT amount_minor, applied, balance_after_minor FROM rgs.seamless_wallet_operations
                WHERE round_id = ? AND kind = ?
                """)
            .params(round, kind.key())
            .query((rs, n) -> new Operation(rs.getLong(1), rs.getObject(2, Boolean.class), rs.getObject(3, Long.class)))
            .single();
    }

    private Debit send(TransactionRequest request, WalletEntryKind kind) {
        TransactionResponse response;
        try {
            response = client.post()
                .uri("/wallet/transactions")
                .contentType(MediaType.APPLICATION_JSON)
                .body(request)
                .retrieve()
                .body(TransactionResponse.class);
        }
        catch (RestClientException error) {
            throw unavailable();
        }
        return confirm(request, kind, response);
    }

    static Debit confirm(TransactionRequest request, WalletEntryKind kind, TransactionResponse response) {
        if (response == null || !request.equals(response.transaction()) || response.balanceAfterMinor() == null
                || response.balanceAfterMinor() < 0) {
            throw unavailable();
        }
        if ("APPLIED".equals(response.status())) {
            return new Debit(true, response.balanceAfterMinor());
        }
        if (kind == WalletEntryKind.DEBIT && "INSUFFICIENT_FUNDS".equals(response.status())) {
            return new Debit(false, response.balanceAfterMinor());
        }
        throw unavailable();
    }

    private static RuntimeException unavailable() {
        return Status.UNAVAILABLE.withDescription("operator wallet did not confirm the request").asRuntimeException();
    }

    private record Operation(long amount, Boolean applied, Long balance) {
    }

    private record BalanceResponse(String playerReference, String currency, Long balanceMinor) {
    }

    record TransactionRequest(String transactionId, String roundId, String playerReference, String currency,
            String operation, long amountMinor) {
    }

    record TransactionResponse(TransactionRequest transaction, String status, Long balanceAfterMinor) {
    }

}
