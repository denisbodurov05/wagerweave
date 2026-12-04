package com.wagerweave.backoffice.catalog.controllers;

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
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;

@RestController
@RequestMapping("/api/backoffice")
class StaffCatalogController {

    private static final String OFFERS = "/operators/{operator}/offers";

    private final RgsOperations rgs;

    StaffCatalogController(RgsOperations rgs) {
        this.rgs = rgs;
    }

    record Game(String key, String title, List<String> skins) {
    }

    record PlannedGame(String key, String title, String family, String createdBy, OffsetDateTime createdAt) {
    }

    record Plan(String key, String title, String family) {
    }

    record Availability(Boolean enabled) {
    }

    @GetMapping("/games")
    Game[] games() {
        return rgs.read("/games", Game[].class);
    }

    @GetMapping("/planned-games")
    PlannedGame[] plannedGames() {
        return rgs.read("/planned-games", PlannedGame[].class);
    }

    @PostMapping(value = "/planned-games", consumes = MediaType.APPLICATION_JSON_VALUE)
    PlannedGame plan(@RequestBody Plan request, Principal staff) {
        return rgs.write(HttpMethod.POST, "/planned-games", request, staff.getName(), PlannedGame.class);
    }

    @GetMapping(OFFERS)
    JsonNode offers(@PathVariable UUID operator, @RequestParam(defaultValue = "") String game) {
        return rgs.read(OFFERS + "?game={game}", JsonNode.class, operator, game);
    }

    @PostMapping(value = OFFERS, consumes = MediaType.APPLICATION_JSON_VALUE)
    JsonNode publish(@PathVariable UUID operator, @RequestBody JsonNode offer, Principal staff) {
        return rgs.write(HttpMethod.POST, OFFERS, offer, staff.getName(), JsonNode.class, operator);
    }

    @PutMapping(value = OFFERS + "/{offerKey}", consumes = MediaType.APPLICATION_JSON_VALUE)
    JsonNode availability(@PathVariable UUID operator, @PathVariable String offerKey,
            @RequestBody Availability availability, Principal staff) {
        return rgs.write(HttpMethod.PUT, OFFERS + "/{offerKey}", availability, staff.getName(), JsonNode.class,
                operator, offerKey);
    }

}
