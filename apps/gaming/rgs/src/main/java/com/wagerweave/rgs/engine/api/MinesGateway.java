package com.wagerweave.rgs.engine.api;

import mines.v1.Mines.*;

public interface MinesGateway {

    StartResponse start(StartRequest request);

    MoveResponse move(MoveRequest request, Variant variant);

    GetRoundResponse round(GetRoundRequest request, Variant variant);

    QuoteResponse quote(QuoteRequest request);

    State open(OpenRequest request);

    State apply(ApplyRequest request);

}
