package com.wagerweave.backoffice.rounds.controllers;

import com.wagerweave.backoffice.operators.api.Operator;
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
class StaffRoundsController {

    private final RgsOperations rgs;

    StaffRoundsController(RgsOperations rgs) {
        this.rgs = rgs;
    }

    record RoundDetail(Operator operator, JsonNode detail) {
    }

    @GetMapping("/operators/{operator}/rounds")
    JsonNode rounds(@PathVariable UUID operator, @RequestParam(defaultValue = "") String game,
            @RequestParam(defaultValue = "") String playerReference, @RequestParam(defaultValue = "") String before,
            @RequestParam(defaultValue = "25") int limit) {
        return rgs.read(
                "/operators/{operator}/rounds?game={game}&playerReference={playerReference}&before={before}&limit={limit}",
                JsonNode.class, operator, game, playerReference, before, limit);
    }

    @GetMapping("/rounds/{roundId}")
    RoundDetail round(@PathVariable UUID roundId) {
        return rgs.read("/rounds/{roundId}", RoundDetail.class, roundId);
    }

}
