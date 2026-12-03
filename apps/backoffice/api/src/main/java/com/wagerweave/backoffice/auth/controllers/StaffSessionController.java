package com.wagerweave.backoffice.auth.controllers;

import com.wagerweave.backoffice.auth.security.StaffPermissions;
import java.util.List;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/backoffice")
class StaffSessionController {

    record Staff(String username, List<String> permissions) {
    }

    record Csrf(String token, String headerName) {
    }

    @GetMapping("/session")
    Staff session(Authentication principal) {
        return new Staff(principal.getName(),
                principal.getAuthorities()
                    .stream()
                    .map(GrantedAuthority::getAuthority)
                    .filter(authority -> !authority.equals(StaffPermissions.STAFF))
                    .sorted()
                    .toList());
    }

    @GetMapping("/csrf")
    Csrf csrf(CsrfToken token) {
        return new Csrf(token.getToken(), token.getHeaderName());
    }

}
