package com.wagerweave.rgs.auth.api;

import java.util.UUID;

public interface OperatorCredentials {

    OperatorIdentity authenticate(String authorization);

    void rotate(OperatorIdentity identity, String authorization, String replacement);

    UUID provisionSandbox(String key, String credential, String staff);

}
