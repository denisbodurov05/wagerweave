package com.wagerweave.backoffice.promotions.controllers;

import com.wagerweave.backoffice.rgs.api.RgsOperations;
import java.security.Principal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/backoffice/operators/{operator}/promotions")
class StaffPromotionsController {

    private static final String PROMOTIONS = "/operators/{operator}/promotions";

    private final RgsOperations rgs;

    StaffPromotionsController(RgsOperations rgs) {
        this.rgs = rgs;
    }

    record Credit(UUID id, String playerReference, String game, String label, long amountMinor) {
    }

    record Grant(UUID id, String playerReference, String game, String label, long amountMinor, String balanceAfterMinor,
            String createdBy, OffsetDateTime createdAt) {
    }

    record Page(List<Grant> grants, UUID nextBefore) {
    }

    @GetMapping
    Page promotions(@PathVariable UUID operator, @RequestParam(defaultValue = "") String game,
            @RequestParam(defaultValue = "") String playerReference, @RequestParam(required = false) UUID before) {
        return rgs.read(PROMOTIONS + "?game={game}&playerReference={playerReference}&before={before}", Page.class,
                operator, game, playerReference, before == null ? "" : before);
    }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    Grant credit(@PathVariable UUID operator, @RequestBody Credit credit, Principal staff) {
        return rgs.write(HttpMethod.POST, PROMOTIONS, credit, staff.getName(), Grant.class, operator);
    }

}
