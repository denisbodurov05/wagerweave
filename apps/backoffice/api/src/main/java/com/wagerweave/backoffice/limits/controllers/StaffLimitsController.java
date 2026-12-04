package com.wagerweave.backoffice.limits.controllers;

import com.wagerweave.backoffice.rgs.api.RgsOperations;
import java.security.Principal;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/backoffice/operators/{operator}/limits")
class StaffLimitsController {

    private static final String LIMITS = "/operators/{operator}/limits";

    private final RgsOperations rgs;

    StaffLimitsController(RgsOperations rgs) {
        this.rgs = rgs;
    }

    record Rule(UUID id, String game, String playerReference, Long maxWagerMinor, boolean blocked, boolean enabled,
            String reason, String updatedBy, OffsetDateTime updatedAt) {
    }

    record Change(String game, String playerReference, Long maxWagerMinor, Boolean blocked, Boolean enabled,
            String reason) {
    }

    @GetMapping
    Rule[] limits(@PathVariable UUID operator, @RequestParam(defaultValue = "") String game,
            @RequestParam(defaultValue = "") String playerReference) {
        return rgs.read(LIMITS + "?game={game}&playerReference={playerReference}", Rule[].class, operator, game,
                playerReference);
    }

    @PutMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    Rule save(@PathVariable UUID operator, @RequestBody Change change, Principal staff) {
        return rgs.write(HttpMethod.PUT, LIMITS, change, staff.getName(), Rule.class, operator);
    }

}
