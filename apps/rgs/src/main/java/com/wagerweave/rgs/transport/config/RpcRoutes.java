package com.wagerweave.rgs.transport.config;

import org.springframework.http.HttpMethod;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;

public final class RpcRoutes {

    public static final String OPERATOR = "/rgs.v1.OperatorService";

    public static final String PLAYER = "/rgs.v1.PlayerService";

    public static final String DEMO = "/tumble.v1.TumbleService";

    public static final String REDEEM = "/RedeemLaunch";

    private static final PathPatternRequestMatcher.Builder PATHS = PathPatternRequestMatcher.withDefaults();

    public static final RequestMatcher OPERATOR_CALL = PATHS.matcher(HttpMethod.POST, OPERATOR + "/*");

    public static final RequestMatcher PLAYER_CALL = PATHS.matcher(HttpMethod.POST, PLAYER + "/*");

    public static final RequestMatcher DEMO_CALL = PATHS.matcher(HttpMethod.POST, DEMO + "/*");

    public static final RequestMatcher REDEEM_CALL = PATHS.matcher(HttpMethod.POST, PLAYER + REDEEM);

    private RpcRoutes() {
    }

}
