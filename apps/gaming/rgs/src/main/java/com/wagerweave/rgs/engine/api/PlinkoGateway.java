package com.wagerweave.rgs.engine.api;

import plinko.v1.Plinko.Board;
import plinko.v1.Plinko.DropRequest;
import plinko.v1.Plinko.DropResponse;
import plinko.v1.Plinko.QuoteRequest;
import plinko.v1.Plinko.Resolution;
import plinko.v1.Plinko.ResolveRequest;

public interface PlinkoGateway {

    Board board();

    DropResponse drop(DropRequest request);

    Board quote(QuoteRequest request);

    Resolution resolve(ResolveRequest request);

}
