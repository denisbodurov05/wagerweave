package com.wagerweave.rgs.engine.api;

import wheel.v1.Wheel.GetPaytableResponse;
import wheel.v1.Wheel.Paytable;
import wheel.v1.Wheel.QuoteRequest;
import wheel.v1.Wheel.ResolveRequest;
import wheel.v1.Wheel.ResolveResponse;
import wheel.v1.Wheel.SpinRequest;
import wheel.v1.Wheel.SpinResponse;

public interface WheelGateway {

    GetPaytableResponse paytable();

    SpinResponse spin(SpinRequest request);

    Paytable quote(QuoteRequest request);

    ResolveResponse resolve(ResolveRequest request);

}
