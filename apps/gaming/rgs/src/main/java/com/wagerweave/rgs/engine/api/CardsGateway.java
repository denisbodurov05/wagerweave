package com.wagerweave.rgs.engine.api;

import cards.v1.Cards.*;

public interface CardsGateway {

    static Game game(String key) {
        return switch (key) {
            case "blackjack" -> Game.GAME_BLACKJACK;
            case "hilo" -> Game.GAME_HILO;
            default -> Game.GAME_UNSPECIFIED;
        };
    }

    static boolean supports(String key) {
        return game(key) != Game.GAME_UNSPECIFIED;
    }

    StartResponse start(StartRequest request);

    MoveResponse move(MoveRequest request, Game game);

    GetRoundResponse round(GetRoundRequest request, Game game);

    QuoteResponse quote(QuoteRequest request);

    State open(OpenRequest request);

    State apply(ApplyRequest request);

}
