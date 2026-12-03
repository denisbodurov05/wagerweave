package com.wagerweave.rgs.backoffice.security;

import java.util.regex.Pattern;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;

@Configuration(proxyBeanMethods = false)
@ConditionalOnProperty(name = "rgs.backoffice.enabled", havingValue = "true")
class BackofficeSecurity {

    private static final Pattern BCRYPT = Pattern.compile("\\$2[aby]\\$[0-9]{2}\\$[./A-Za-z0-9]{53}");

    @Bean
    @Order(1)
    SecurityFilterChain staffSecurityChain(HttpSecurity http, Environment env) throws Exception {
        if (!"sandbox".equals(env.getProperty("rgs.mode"))) {
            throw new IllegalStateException("The backoffice requires RGS_MODE=sandbox");
        }
        String username = env.getProperty("RGS_BACKOFFICE_USERNAME", "").strip();
        String hash = env.getProperty("RGS_BACKOFFICE_PASSWORD_HASH", "");
        if (username.isEmpty() || !BCRYPT.matcher(hash).matches()) {
            throw new IllegalStateException("Set RGS_BACKOFFICE_USERNAME and a bcrypt RGS_BACKOFFICE_PASSWORD_HASH");
        }

        var user = User.withUsername(username).password(hash).roles("PROVIDER_STAFF").build();
        var provider = new DaoAuthenticationProvider(new InMemoryUserDetailsManager(user));
        provider.setPasswordEncoder(new BCryptPasswordEncoder());

        return http.securityMatcher("/api/backoffice/**")
            .authenticationProvider(provider)
            .csrf(Customizer.withDefaults())
            .httpBasic(AbstractHttpConfigurer::disable)
            .requestCache(AbstractHttpConfigurer::disable)
            .authorizeHttpRequests(routes -> routes.requestMatchers(HttpMethod.GET, "/api/backoffice/csrf")
                .permitAll()
                .anyRequest()
                .hasRole("PROVIDER_STAFF"))
            .exceptionHandling(
                    errors -> errors.authenticationEntryPoint((request, response, error) -> response.setStatus(401))
                        .accessDeniedHandler((request, response, error) -> response.setStatus(403)))
            .formLogin(login -> login.loginPage("/api/backoffice/login")
                .loginProcessingUrl("/api/backoffice/login")
                .permitAll()
                .successHandler((request, response, authentication) -> response.setStatus(204))
                .failureHandler((request, response, error) -> response.setStatus(401)))
            .logout(logout -> logout.logoutUrl("/api/backoffice/logout")
                .logoutSuccessHandler((request, response, authentication) -> response.setStatus(204)))
            .build();
    }

}
