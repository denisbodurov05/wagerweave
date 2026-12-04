package com.wagerweave.rgs.engine.services;

import cards.v1.Cards.*;
import com.wagerweave.rgs.engine.api.CardsGateway;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import java.util.List;
import org.springframework.stereotype.Component;

@Component
class CardEngines implements CardsGateway {

    private final BlackjackEngine blackjack;

    private final HiLoEngine hilo;

    CardEngines(BlackjackEngine blackjack, HiLoEngine hilo) {
        this.blackjack = blackjack;
        this.hilo = hilo;
    }

    private CardEngineClient engine(Game game) {
        return switch (game) {
            case GAME_BLACKJACK -> blackjack;
            case GAME_HILO -> hilo;
            default -> throw Status.INVALID_ARGUMENT.withDescription("Unsupported card game").asRuntimeException();
        };
    }

    @Override
    public StartResponse start(StartRequest request) {
        return engine(request.getGame()).start(request);
    }

    @Override
    public MoveResponse move(MoveRequest request, Game game) {
        CardEngineClient owner = game == Game.GAME_UNSPECIFIED
                ? legacyRound(GetRoundRequest.newBuilder().setRoundId(request.getRoundId()).build()).engine()
                : engine(game);
        return owner.move(request);
    }

    @Override
    public GetRoundResponse round(GetRoundRequest request, Game game) {
        return game == Game.GAME_UNSPECIFIED ? legacyRound(request).response() : engine(game).round(request);
    }

    @Override
    public QuoteResponse quote(QuoteRequest request) {
        return engine(request.getGame()).quote(request);
    }

    @Override
    public State open(OpenRequest request) {
        return engine(request.getGame()).open(request);
    }

    @Override
    public State apply(ApplyRequest request) {
        return engine(request.getState().getRound().getGame()).apply(request);
    }

    private DemoRound legacyRound(GetRoundRequest request) {
        // Older clients use the shared demo route and send only the round ID.
        if (!blackjack.configured() && !hilo.configured()) {
            throw Status.UNAVAILABLE.withDescription("No card game engines are configured").asRuntimeException();
        }
        DemoRound found = null;
        StatusRuntimeException failure = null;
        for (CardEngineClient candidate : List.of(blackjack, hilo)) {
            if (!candidate.configured()) {
                continue;
            }
            GetRoundResponse response;
            try {
                response = candidate.round(request, 1);
            }
            catch (StatusRuntimeException error) {
                if (error.getStatus().getCode() != Status.Code.NOT_FOUND) {
                    failure = error;
                }
                continue;
            }
            if (found != null) {
                throw Status.FAILED_PRECONDITION.withDescription("Use the game-specific demo route for this round")
                    .asRuntimeException();
            }
            found = new DemoRound(candidate, response);
        }
        if (found != null) {
            return found;
        }
        if (failure != null) {
            throw failure;
        }
        throw Status.NOT_FOUND.withDescription("Demo round expired").asRuntimeException();
    }

    private record DemoRound(CardEngineClient engine, GetRoundResponse response) {
    }

}
