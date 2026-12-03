package com.wagerweave.backoffice.operations.controllers;

import com.wagerweave.backoffice.rgs.api.RgsOperations;
import jakarta.servlet.http.HttpServletRequest;
import java.security.Principal;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(StaffOperationsController.API)
class StaffOperationsController {

    static final String API = "/api/backoffice";

    private final RgsOperations rgs;

    StaffOperationsController(RgsOperations rgs) {
        this.rgs = rgs;
    }

    @GetMapping({ "/overview", "/games", "/operators", "/operators/{operator}/offers", "/operators/{operator}/rounds",
            "/rounds/{roundId}", "/operators/{operator}/audit", "/operators/{operator}/players",
            "/operators/{operator}/transactions", "/operators/{operator}/limits", "/operators/{operator}/promotions" })
    ResponseEntity<byte[]> read(HttpServletRequest request) {
        return rgs.read(path(request), request.getQueryString());
    }

    @PostMapping(value = { "/operators", "/operators/{operator}/offers", "/operators/{operator}/promotions",
            "/operators/{operator}/players/revoke-sessions" }, consumes = MediaType.APPLICATION_JSON_VALUE)
    ResponseEntity<byte[]> create(HttpServletRequest request, @RequestBody byte[] body, Principal staff) {
        return rgs.write(HttpMethod.POST, path(request), body, staff.getName());
    }

    @PutMapping(value = { "/operators/{operator}/offers/{offerKey}", "/operators/{operator}/limits" },
            consumes = MediaType.APPLICATION_JSON_VALUE)
    ResponseEntity<byte[]> update(HttpServletRequest request, @RequestBody byte[] body, Principal staff) {
        return rgs.write(HttpMethod.PUT, path(request), body, staff.getName());
    }

    private static String path(HttpServletRequest request) {
        return request.getRequestURI().substring(request.getContextPath().length() + API.length());
    }

}
