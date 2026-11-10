package com.wagerweave.rgs.engine.api;

import tumble.v1.Tumble.HealthRequest;
import tumble.v1.Tumble.HealthResponse;
import tumble.v1.Tumble.QuoteWagerRequest;
import tumble.v1.Tumble.QuoteWagerResponse;
import tumble.v1.Tumble.RoundInput;
import tumble.v1.Tumble.RoundResolution;
import tumble.v1.Tumble.SpinRequest;
import tumble.v1.Tumble.SpinResponse;

public interface TumbleGateway {

    boolean sandbox();

    SpinResponse spin(SpinRequest request);

    HealthResponse health(HealthRequest request);

    QuoteWagerResponse quote(QuoteWagerRequest request);

    RoundResolution resolve(RoundInput input);

    RoundResolution voidRound(RoundInput input);

}
