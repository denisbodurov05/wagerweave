package com.wagerweave.rgs.engine.services;

import com.wagerweave.rgs.engine.api.MinesGateway;
import io.grpc.Status;
import mines.v1.Mines.*;
import org.springframework.stereotype.Component;

@Component
class RevealEngines implements MinesGateway {

    private final MinesEngine mines;

    private final SpireEngine spire;

    RevealEngines(MinesEngine mines, SpireEngine spire) {
        this.mines = mines;
        this.spire = spire;
    }

    private RevealEngineClient engine(Variant variant) {
        return switch (variant) {
            case VARIANT_CASINO -> mines;
            case VARIANT_SPIRE -> spire;
            default -> throw Status.INVALID_ARGUMENT.withDescription("Unsupported game").asRuntimeException();
        };
    }

    @Override
    public StartResponse start(StartRequest request) {
        return engine(request.getVariant()).start(request);
    }

    @Override
    public MoveResponse move(MoveRequest request, Variant variant) {
        return engine(variant).move(request);
    }

    @Override
    public GetRoundResponse round(GetRoundRequest request, Variant variant) {
        return engine(variant).round(request);
    }

    @Override
    public QuoteResponse quote(QuoteRequest request) {
        return engine(request.getVariant()).quote(request);
    }

    @Override
    public State open(OpenRequest request) {
        return engine(request.getVariant()).open(request);
    }

    @Override
    public State apply(ApplyRequest request) {
        return engine(request.getState().getRound().getVariant()).apply(request);
    }

}
