package com.wagerweave.rgs.auth.api;

public interface OperatorCredentials {

    OperatorIdentity authenticate(String authorization);

    void rotate(OperatorIdentity identity, String authorization, String replacement);

}
