package com.wagerweave.rgs.auth.services;

import com.wagerweave.rgs.audit.api.OperatorAudit;
import com.wagerweave.rgs.auth.api.OperatorCredentials;
import com.wagerweave.rgs.auth.api.OperatorIdentity;
import com.wagerweave.rgs.Tokens;
import com.wagerweave.rgs.auth.repositories.OperatorCredentialRepository;
import io.grpc.Status;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

@Service
@ConditionalOnProperty(name = "rgs.mode", havingValue = "sandbox")
class OperatorCredentialService implements OperatorCredentials {

    private static final Status UNAUTHENTICATED = Status.UNAUTHENTICATED
        .withDescription("operator credential required");

    private static final Pattern OPERATOR_KEY = Pattern.compile("[a-z0-9][a-z0-9-]{0,62}");

    private final OperatorCredentialRepository credentials;

    private final TransactionTemplate transactions;

    private final OperatorAudit audit;

    OperatorCredentialService(OperatorCredentialRepository credentials, TransactionTemplate transactions,
            OperatorAudit audit) {
        this.credentials = credentials;
        this.transactions = transactions;
        this.audit = audit;
    }

    @Override
    public OperatorIdentity authenticate(String authorization) {
        String token = Tokens.bearer(authorization);
        if (token == null) {
            throw UNAUTHENTICATED.asRuntimeException();
        }
        return credentials.findOperator(Tokens.digest(token))
            .map(OperatorIdentity::new)
            .orElseThrow(UNAUTHENTICATED::asRuntimeException);
    }

    @Override
    public UUID provisionSandbox(String key, String credential, String staff) {
        if (key == null || !OPERATOR_KEY.matcher(key).matches() || !Tokens.valid(credential)) {
            throw Status.INVALID_ARGUMENT.withDescription("Provide a valid operator key and generated credential.")
                .asRuntimeException();
        }
        byte[] digest = Tokens.digest(credential);
        try {
            return transactions.execute(transaction -> {
                var created = credentials.provisionSandbox(key, digest);
                if (created.isPresent()) {
                    UUID id = created.get();
                    audit.record(id, "operator.created", id, Map.of("staff", staff));
                    return id;
                }
                return credentials.sandboxOperator(key, digest)
                    .orElseThrow(() -> Status.ALREADY_EXISTS.withDescription("Operator key is already in use.")
                        .asRuntimeException());
            });
        }
        catch (DuplicateKeyException error) {
            throw Status.ALREADY_EXISTS.withDescription("Credential cannot be assigned.").asRuntimeException();
        }
    }

    @Override
    public void rotate(OperatorIdentity identity, String authorization, String replacement) {
        String current = Tokens.bearer(authorization);
        if (current == null) {
            throw UNAUTHENTICATED.asRuntimeException();
        }
        if (!Tokens.valid(replacement) || current.equals(replacement)) {
            throw Status.INVALID_ARGUMENT
                .withDescription("provide a different URL-safe credential of 32 to 128 characters")
                .asRuntimeException();
        }
        try {
            transactions.executeWithoutResult(transaction -> {
                if (!credentials.rotate(identity.id(), Tokens.digest(current), Tokens.digest(replacement))) {
                    throw UNAUTHENTICATED.asRuntimeException();
                }
                audit.record(identity.id(), "operator.credential_rotated", identity.id(), Map.of());
            });
        }
        catch (DuplicateKeyException error) {
            throw Status.ALREADY_EXISTS.withDescription("credential cannot be assigned").asRuntimeException();
        }
    }

}
