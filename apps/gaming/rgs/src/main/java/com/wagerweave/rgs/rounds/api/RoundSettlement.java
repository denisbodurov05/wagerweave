package com.wagerweave.rgs.rounds.api;

import com.wagerweave.rgs.sessions.api.PlayerIdentity;
import java.util.UUID;
import mines.v1.Mines.MoveRequest;
import rgs.v1.Rgs.MoveShellRequest;
import rgs.v1.Rgs.Round;
import rgs.v1.Rgs.SpinRequest;

public interface RoundSettlement {

    Round spin(PlayerIdentity actor, SpinRequest request);

    Round moveMines(PlayerIdentity actor, MoveRequest request);

    Round moveCards(PlayerIdentity actor, cards.v1.Cards.MoveRequest request);

    Round moveShell(PlayerIdentity actor, MoveShellRequest request);

    Round voidRound(UUID operator, String roundId, String reason);

}
