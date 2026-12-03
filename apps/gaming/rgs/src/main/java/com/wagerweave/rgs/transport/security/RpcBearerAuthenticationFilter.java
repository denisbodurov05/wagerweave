package com.wagerweave.rgs.transport.security;

import com.wagerweave.rgs.auth.api.OperatorCredentials;
import com.wagerweave.rgs.sessions.api.PlayerSessions;
import com.wagerweave.rgs.transport.config.RpcRoutes;
import com.wagerweave.rgs.transport.enums.RpcRole;
import com.wagerweave.rgs.transport.services.UnaryRpc;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

public class RpcBearerAuthenticationFilter extends OncePerRequestFilter {

    private final OperatorCredentials operators;

    private final PlayerSessions players;

    private final UnaryRpc rpc;

    public RpcBearerAuthenticationFilter(OperatorCredentials operators, PlayerSessions players, UnaryRpc rpc) {
        this.operators = operators;
        this.players = players;
        this.rpc = rpc;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return RpcRoutes.REDEEM_CALL.matches(request)
                || !(RpcRoutes.OPERATOR_CALL.matches(request) || RpcRoutes.PLAYER_CALL.matches(request));
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        RpcRole role = RpcRoutes.OPERATOR_CALL.matches(request) ? RpcRole.OPERATOR : RpcRole.PLAYER;
        String header = request.getHeader("Authorization");
        try {
            Object identity = role == RpcRole.OPERATOR ? operators.authenticate(header) : players.authenticate(header);
            var authentication = UsernamePasswordAuthenticationToken.authenticated(identity, null,
                    List.of(new SimpleGrantedAuthority(role.name())));
            var context = SecurityContextHolder.createEmptyContext();
            context.setAuthentication(authentication);
            SecurityContextHolder.setContext(context);
        }
        catch (RuntimeException error) {
            rpc.writeFailure(request, response, rpc.publicStatus(request, error));
            return;
        }
        chain.doFilter(request, response);
    }

}
