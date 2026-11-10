package com.wagerweave.rgs.rounds.api;

import com.wagerweave.rgs.sessions.api.PlayerIdentity;
import java.util.UUID;
import rgs.v1.Rgs.Round;
import rgs.v1.Rgs.SpinRequest;

public interface RoundSettlement {

    Round spin(PlayerIdentity actor, SpinRequest request);

    Round voidRound(UUID operator, String roundId, String reason);

}
