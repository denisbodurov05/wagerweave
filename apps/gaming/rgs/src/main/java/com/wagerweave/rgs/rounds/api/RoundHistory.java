package com.wagerweave.rgs.rounds.api;

import com.wagerweave.rgs.sessions.api.PlayerIdentity;
import java.util.List;
import java.util.UUID;
import rgs.v1.Rgs.GetOperatorRoundResponse;
import rgs.v1.Rgs.Round;
import rgs.v1.Rgs.RoundSummary;

public interface RoundHistory {

    record Page(List<RoundSummary> rounds, String nextCursor) {
    }

    Round get(UUID operator, UUID player, String roundId);

    GetOperatorRoundResponse operatorRound(UUID operator, String roundId);

    RoundSummary pending(PlayerIdentity identity);

    Page list(UUID operator, UUID player, String reference, String game, String before, int limit);

}
