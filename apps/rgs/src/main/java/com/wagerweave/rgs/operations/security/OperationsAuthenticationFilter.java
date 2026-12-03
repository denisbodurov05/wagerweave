package com.wagerweave.rgs.operations.security;

import com.wagerweave.rgs.Tokens;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

public final class OperationsAuthenticationFilter extends OncePerRequestFilter {

    public static final String AUTHORITY = "BACKOFFICE_API";

    private final byte[] digest;

    public OperationsAuthenticationFilter(String token) {
        this.digest = Tokens.digest(token);
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String token = Tokens.bearer(request.getHeader(HttpHeaders.AUTHORIZATION));
        if (token != null && MessageDigest.isEqual(digest, Tokens.digest(token))) {
            String staff = staffName(request);
            if (staff != null) {
                var context = SecurityContextHolder.createEmptyContext();
                context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(staff, null,
                        AuthorityUtils.createAuthorityList(AUTHORITY)));
                SecurityContextHolder.setContext(context);
            }
        }
        chain.doFilter(request, response);
    }

    private static String staffName(HttpServletRequest request) {
        String encoded = request.getHeader("X-Backoffice-Staff");
        if (encoded == null) {
            return "GET".equals(request.getMethod()) ? "backoffice-api" : null;
        }
        try {
            String staff = new String(Base64.getUrlDecoder().decode(encoded), StandardCharsets.UTF_8);
            return staff.isBlank() || staff.codePoints().anyMatch(Character::isISOControl) ? null : staff;
        }
        catch (IllegalArgumentException error) {
            return null;
        }
    }

}
