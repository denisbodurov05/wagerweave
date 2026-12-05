package com.wagerweave.backoffice.auth.security;

import com.wagerweave.backoffice.auth.config.StaffAccountProperties;
import jakarta.servlet.DispatcherType;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.regex.Pattern;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;

@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(StaffAccountProperties.class)
class StaffSecurityConfiguration {

    private static final Pattern BCRYPT = Pattern.compile("\\$2[aby]\\$[0-9]{2}\\$[./A-Za-z0-9]{53}");

    @Bean
    @Order(1)
    SecurityFilterChain staffSecurityChain(HttpSecurity http, StaffAccountProperties account) throws Exception {
        var provider = new DaoAuthenticationProvider(new InMemoryUserDetailsManager(staffAccount(account)));
        provider.setPasswordEncoder(new BCryptPasswordEncoder());

        return http.securityMatcher("/api/backoffice/**")
            .authenticationProvider(provider)
            .csrf(Customizer.withDefaults())
            .httpBasic(AbstractHttpConfigurer::disable)
            .requestCache(AbstractHttpConfigurer::disable)
            .authorizeHttpRequests(routes -> routes.requestMatchers(HttpMethod.GET, "/api/backoffice/csrf")
                .permitAll()
                .requestMatchers(HttpMethod.POST, "/api/backoffice/operators",
                        "/api/backoffice/operators/*/players/revoke-sessions")
                .hasAuthority(StaffPermissions.OPERATORS)
                .requestMatchers(HttpMethod.POST, "/api/backoffice/operators/*/offers", "/api/backoffice/planned-games")
                .hasAuthority(StaffPermissions.GAMES)
                .requestMatchers(HttpMethod.PUT, "/api/backoffice/operators/*/offers/*")
                .hasAuthority(StaffPermissions.GAMES)
                .requestMatchers(HttpMethod.POST, "/api/backoffice/operators/*/promotions")
                .hasAuthority(StaffPermissions.PROMOTIONS)
                .requestMatchers(HttpMethod.PUT, "/api/backoffice/operators/*/limits")
                .hasAuthority(StaffPermissions.LIMITS)
                .requestMatchers(HttpMethod.GET, "/api/backoffice/**")
                .hasAuthority(StaffPermissions.STAFF)
                .anyRequest()
                .denyAll())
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

    static UserDetails staffAccount(StaffAccountProperties account) {
        String username = account.username().strip();
        String hash = account.passwordHash();
        if (username.isEmpty() || username.codePoints().anyMatch(Character::isISOControl)
                || !BCRYPT.matcher(hash).matches()) {
            throw new IllegalStateException("Set BACKOFFICE_USERNAME and a bcrypt BACKOFFICE_PASSWORD_HASH");
        }

        var authorities = new LinkedHashSet<String>();
        authorities.add(StaffPermissions.STAFF);
        for (String permission : Arrays.stream(account.permissions().split(","))
            .map(String::strip)
            .filter(value -> !value.isEmpty())
            .toList()) {
            if (!StaffPermissions.MANAGE.contains(permission)) {
                throw new IllegalStateException("BACKOFFICE_PERMISSIONS contains an unknown permission");
            }
            authorities.add(permission);
        }
        return User.withUsername(username).password(hash).authorities(authorities.toArray(String[]::new)).build();
    }

    @Bean
    @Order(2)
    SecurityFilterChain healthSecurityChain(HttpSecurity http) throws Exception {
        return http.csrf(AbstractHttpConfigurer::disable)
            .httpBasic(AbstractHttpConfigurer::disable)
            .formLogin(AbstractHttpConfigurer::disable)
            .logout(AbstractHttpConfigurer::disable)
            .requestCache(AbstractHttpConfigurer::disable)
            .authorizeHttpRequests(routes -> routes.dispatcherTypeMatchers(DispatcherType.ERROR)
                .permitAll()
                .requestMatchers(HttpMethod.GET, "/healthz", "/readyz")
                .permitAll()
                .anyRequest()
                .denyAll())
            .build();
    }

}
