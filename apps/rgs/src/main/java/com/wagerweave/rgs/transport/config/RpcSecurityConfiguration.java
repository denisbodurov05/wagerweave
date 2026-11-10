package com.wagerweave.rgs.transport.config;

import com.wagerweave.rgs.auth.api.OperatorCredentials;
import com.wagerweave.rgs.engine.api.TumbleGateway;
import com.wagerweave.rgs.sessions.api.PlayerSessions;
import com.wagerweave.rgs.transport.enums.RpcRole;
import com.wagerweave.rgs.transport.security.RpcBearerAuthenticationFilter;
import com.wagerweave.rgs.transport.services.UnaryRpc;
import io.grpc.Status;
import jakarta.servlet.DispatcherType;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.AnonymousAuthenticationFilter;
import org.springframework.security.web.context.NullSecurityContextRepository;

@Configuration(proxyBeanMethods = false)
class RpcSecurityConfiguration {

    @Bean
    SecurityFilterChain rpcSecurity(HttpSecurity http, TumbleGateway engine, UnaryRpc rpc,
            ObjectProvider<OperatorCredentials> operators, ObjectProvider<PlayerSessions> players) throws Exception {
        http.csrf(AbstractHttpConfigurer::disable)
            .httpBasic(AbstractHttpConfigurer::disable)
            .formLogin(AbstractHttpConfigurer::disable)
            .logout(AbstractHttpConfigurer::disable)
            .requestCache(AbstractHttpConfigurer::disable)
            .securityContext(config -> config.securityContextRepository(new NullSecurityContextRepository()))
            .sessionManagement(config -> config.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .exceptionHandling(config -> config
                .authenticationEntryPoint(
                        (request, response, error) -> rpc.writeFailure(request, response, Status.UNAUTHENTICATED))
                .accessDeniedHandler(
                        (request, response, error) -> rpc.writeFailure(request, response, Status.PERMISSION_DENIED)))
            .authorizeHttpRequests(routes -> {
                routes.dispatcherTypeMatchers(DispatcherType.ERROR)
                    .permitAll()
                    .requestMatchers("/healthz", "/readyz")
                    .permitAll()
                    .requestMatchers(RpcRoutes.DEMO_CALL)
                    .permitAll();
                if (engine.sandbox()) {
                    routes.requestMatchers(RpcRoutes.REDEEM_CALL)
                        .permitAll()
                        .requestMatchers(RpcRoutes.OPERATOR_CALL)
                        .hasAuthority(RpcRole.OPERATOR.name())
                        .requestMatchers(RpcRoutes.PLAYER_CALL)
                        .hasAuthority(RpcRole.PLAYER.name());
                }
                else {
                    routes.requestMatchers(RpcRoutes.OPERATOR_CALL, RpcRoutes.PLAYER_CALL).permitAll();
                }
                routes.anyRequest().denyAll();
            });
        if (engine.sandbox()) {
            http.addFilterBefore(new RpcBearerAuthenticationFilter(operators.getObject(), players.getObject(), rpc),
                    AnonymousAuthenticationFilter.class);
        }
        return http.build();
    }

}
