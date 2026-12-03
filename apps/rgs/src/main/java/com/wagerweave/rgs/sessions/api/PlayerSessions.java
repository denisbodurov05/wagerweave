package com.wagerweave.rgs.sessions.api;

import java.nio.charset.StandardCharsets;
import java.util.UUID;
import rgs.v1.Rgs.LaunchRequest;
import rgs.v1.Rgs.LaunchResponse;

public interface PlayerSessions {

    record RedeemedSession(String token, PlayerIdentity identity, long balance) {
    }

    LaunchResponse launch(UUID operator, LaunchRequest request);

    RedeemedSession redeem(String launchToken);

    PlayerIdentity authenticate(String authorization);

    void end(PlayerIdentity identity);

    default int revokePlayerSessions(UUID operator, String playerReference) {
        return revokePlayerSessions(operator, playerReference, "");
    }

    int revokePlayerSessions(UUID operator, String playerReference, String staff);

    // Used in the wager transaction so logout, revocation, and admission serialize per
    // player.
    void lockPlayer(PlayerIdentity identity);

    boolean isActive(PlayerIdentity identity);

    static boolean validPlayerReference(String value) {
        return !value.isEmpty() && value.getBytes(StandardCharsets.UTF_8).length <= 128 && value.equals(value.strip())
                && value.codePoints().noneMatch(Character::isISOControl);
    }

}
