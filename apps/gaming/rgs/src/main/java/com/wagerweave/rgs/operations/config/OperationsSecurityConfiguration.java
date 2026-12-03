package com.wagerweave.rgs.operations.config;

import com.wagerweave.rgs.Tokens;
import com.wagerweave.rgs.operations.security.OperationsAuthenticationFilter;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.core.env.Environment;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.AnonymousAuthenticationFilter;
import org.springframework.security.web.context.NullSecurityContextRepository;

@Configuration(proxyBeanMethods = false)
@ConditionalOnProperty(name = "rgs.operations.enabled", havingValue = "true")
class OperationsSecurityConfiguration {

    @Bean
    @Order(1)
    SecurityFilterChain operationsSecurity(HttpSecurity http, Environment env) throws Exception {
        if (!"sandbox".equals(env.getProperty("rgs.mode"))) {
            throw new IllegalStateException("RGS operations require RGS_MODE=sandbox");
        }
        String token = env.getProperty("BACKOFFICE_RGS_TOKEN");
        if (!Tokens.valid(token)) {
            throw new IllegalStateException("Set BACKOFFICE_RGS_TOKEN to a 32–128 character URL-safe token");
        }
        return http.securityMatcher("/internal/operations/**")
            .csrf(AbstractHttpConfigurer::disable)
            .httpBasic(AbstractHttpConfigurer::disable)
            .formLogin(AbstractHttpConfigurer::disable)
            .logout(AbstractHttpConfigurer::disable)
            .requestCache(AbstractHttpConfigurer::disable)
            .securityContext(config -> config.securityContextRepository(new NullSecurityContextRepository()))
            .sessionManagement(config -> config.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .exceptionHandling(
                    errors -> errors.authenticationEntryPoint((request, response, error) -> response.setStatus(401)))
            .authorizeHttpRequests(routes -> routes.anyRequest().hasAuthority(OperationsAuthenticationFilter.AUTHORITY))
            .addFilterBefore(new OperationsAuthenticationFilter(token), AnonymousAuthenticationFilter.class)
            .build();
    }

}
