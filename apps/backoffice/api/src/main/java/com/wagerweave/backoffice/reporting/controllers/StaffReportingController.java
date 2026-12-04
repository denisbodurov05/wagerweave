package com.wagerweave.backoffice.reporting.controllers;

import com.wagerweave.backoffice.rgs.api.RgsOperations;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;

@RestController
@RequestMapping("/api/backoffice")
class StaffReportingController {

    private final RgsOperations rgs;

    StaffReportingController(RgsOperations rgs) {
        this.rgs = rgs;
    }

    record Overview(long operators, long enabledOffers, long roundsLastDay, long pendingRounds) {
    }

    record Day(String date, long rounds, String wageredMinor, String paidMinor) {
    }

    @GetMapping("/overview")
    Overview overview() {
        return rgs.read("/overview", Overview.class);
    }

    @GetMapping("/overview/performance")
    Day[] performance(@RequestParam(defaultValue = "30") int days, @RequestParam(defaultValue = "") String game,
            @RequestParam(required = false) UUID operator) {
        return rgs.read("/overview/performance?days={days}&game={game}&operator={operator}", Day[].class, days, game,
                operator == null ? "" : operator);
    }

    @GetMapping("/operators/{operator}/audit")
    JsonNode audit(@PathVariable UUID operator, @RequestParam(defaultValue = "0") long before,
            @RequestParam(defaultValue = "25") int limit) {
        return rgs.read("/operators/{operator}/audit?before={before}&limit={limit}", JsonNode.class, operator, before,
                limit);
    }

}
