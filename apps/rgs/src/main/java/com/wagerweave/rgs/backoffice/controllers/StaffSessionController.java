package com.wagerweave.rgs.backoffice.controllers;

import java.security.Principal;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/backoffice")
@ConditionalOnProperty(name = "rgs.backoffice.enabled", havingValue = "true")
class StaffSessionController {

    record Staff(String username) {
    }

    record Csrf(String token, String headerName) {
    }

    @GetMapping("/session")
    Staff session(Principal principal) {
        return new Staff(principal.getName());
    }

    @GetMapping("/csrf")
    Csrf csrf(CsrfToken token) {
        return new Csrf(token.getToken(), token.getHeaderName());
    }

}
