package com.wagerweave.rgs.transport.config;

import org.springframework.http.HttpMethod;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;

public final class RpcRoutes {

    public static final String OPERATOR = "/rgs.v1.OperatorService";

    public static final String PLAYER = "/rgs.v1.PlayerService";

    public static final String DEMO = "/tumble.v1.TumbleService";

    public static final String PLINKO_DEMO = "/plinko.v1.PlinkoService";

    public static final String WHEEL_DEMO = "/wheel.v1.WheelService";

    public static final String MINES_DEMO = "/mines.v1.MinesService";

    public static final String SPIRE_DEMO = "/spire" + MINES_DEMO;

    public static final String CARDS_DEMO = "/cards.v1.CardsService";

    public static final String BLACKJACK_DEMO = "/blackjack" + CARDS_DEMO;

    public static final String HILO_DEMO = "/hilo" + CARDS_DEMO;

    public static final String REDEEM = "/RedeemLaunch";

    private static final PathPatternRequestMatcher.Builder PATHS = PathPatternRequestMatcher.withDefaults();

    public static final RequestMatcher OPERATOR_CALL = PATHS.matcher(HttpMethod.POST, OPERATOR + "/*");

    public static final RequestMatcher PLAYER_CALL = PATHS.matcher(HttpMethod.POST, PLAYER + "/*");

    public static final RequestMatcher DEMO_CALL = new org.springframework.security.web.util.matcher.OrRequestMatcher(
            PATHS.matcher(HttpMethod.POST, DEMO + "/*"), PATHS.matcher(HttpMethod.POST, PLINKO_DEMO + "/*"),
            PATHS.matcher(HttpMethod.POST, WHEEL_DEMO + "/*"), PATHS.matcher(HttpMethod.POST, MINES_DEMO + "/*"),
            PATHS.matcher(HttpMethod.POST, SPIRE_DEMO + "/*"), PATHS.matcher(HttpMethod.POST, CARDS_DEMO + "/*"),
            PATHS.matcher(HttpMethod.POST, BLACKJACK_DEMO + "/*"), PATHS.matcher(HttpMethod.POST, HILO_DEMO + "/*"));

    public static final RequestMatcher REDEEM_CALL = PATHS.matcher(HttpMethod.POST, PLAYER + REDEEM);

    private RpcRoutes() {
    }

}
