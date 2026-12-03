package com.wagerweave.rgs.rounds.services;

import com.wagerweave.rgs.rounds.api.RoundHistory;
import com.wagerweave.rgs.rounds.repositories.RoundReadRepository;
import com.wagerweave.rgs.sessions.api.PlayerIdentity;
import com.wagerweave.rgs.sessions.api.PlayerSessions;
import com.wagerweave.rgs.wallet.api.Wallet;
import io.grpc.Status;
import java.util.List;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;
import rgs.v1.Rgs.GetOperatorRoundResponse;
import rgs.v1.Rgs.Round;
import rgs.v1.Rgs.RoundSummary;

@Service
@ConditionalOnProperty(name = "rgs.mode", havingValue = "sandbox")
class RoundHistoryService implements RoundHistory {

    private final RoundReadRepository rounds;

    private final Wallet wallet;

    RoundHistoryService(RoundReadRepository rounds, Wallet wallet) {
        this.rounds = rounds;
        this.wallet = wallet;
    }

    @Override
    public Round get(UUID operator, UUID player, String roundId) {
        return rounds.read(rounds.find(operator, player, requireId(roundId, "valid round ID required")));
    }

    @Override
    public GetOperatorRoundResponse operatorRound(UUID operator, String roundId) {
        UUID id = requireId(roundId, "valid round ID required");
        var stored = rounds.find(operator, null, id);
        return GetOperatorRoundResponse.newBuilder()
            .setRound(rounds.read(stored))
            .setPlayerReference(stored.reference())
            .addAllWalletEntries(wallet.entries(operator, id))
            .build();
    }

    @Override
    public RoundSummary pending(PlayerIdentity identity) {
        return rounds.pending(identity);
    }

    @Override
    public Page list(UUID operator, UUID player, String reference, String game, String before, int requestedLimit) {
        int limit = requestedLimit == 0 ? 20 : requestedLimit;
        if (limit < 0 || limit > 100 || (!reference.isEmpty() && !PlayerSessions.validPlayerReference(reference))) {
            throw Status.INVALID_ARGUMENT.withDescription("invalid history filter or limit").asRuntimeException();
        }
        UUID cursor = before.isEmpty() ? null : requireId(before, "invalid history cursor");
        List<RoundSummary> rows = rounds.list(operator, player, reference, game, cursor, limit + 1);
        return rows.size() > limit ? new Page(rows.subList(0, limit), rows.get(limit - 1).getId()) : new Page(rows, "");
    }

    static UUID requireId(String input, String message) {
        try {
            UUID parsed = UUID.fromString(input);
            if (parsed.toString().equalsIgnoreCase(input)) {
                return parsed;
            }
        }
        catch (IllegalArgumentException ignored) {
            // UUID.fromString also accepts shortened input. Require the canonical form.
        }
        throw Status.INVALID_ARGUMENT.withDescription(message).asRuntimeException();
    }

}
