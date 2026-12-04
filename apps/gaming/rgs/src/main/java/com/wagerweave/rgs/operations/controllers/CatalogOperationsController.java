package com.wagerweave.rgs.operations.controllers;

import com.google.protobuf.InvalidProtocolBufferException;
import com.google.protobuf.util.JsonFormat;
import com.wagerweave.rgs.catalog.api.OfferCatalog;
import com.wagerweave.rgs.catalog.api.PlannedGames;
import com.wagerweave.rgs.operations.repositories.OperationsReadRepository;
import com.wagerweave.rgs.operations.repositories.StaffRecordRepository;
import com.wagerweave.rgs.operations.repositories.StaffRecordRepository.Game;
import java.security.Principal;
import java.util.List;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import rgs.v1.Rgs.PublishOfferRequest;

@RestController
@RequestMapping("/internal/operations")
@ConditionalOnProperty(name = "rgs.operations.enabled", havingValue = "true")
class CatalogOperationsController {

    private final StaffRecordRepository records;

    private final OperationsReadRepository operators;

    private final OfferCatalog catalog;

    private final PlannedGames planned;

    CatalogOperationsController(StaffRecordRepository records, OperationsReadRepository operators, OfferCatalog catalog,
            PlannedGames planned) {
        this.records = records;
        this.operators = operators;
        this.catalog = catalog;
        this.planned = planned;
    }

    record Availability(Boolean enabled) {
    }

    @GetMapping("/games")
    List<Game> games() {
        return records.games();
    }

    @GetMapping("/planned-games")
    List<PlannedGames.Game> plannedGames() {
        return planned.list();
    }

    @PostMapping("/planned-games")
    PlannedGames.Game addPlannedGame(@RequestBody PlannedGames.Entry entry, Principal staff) {
        return planned.add(entry, staff.getName());
    }

    @PostMapping(value = "/operators/{operator}/offers", consumes = MediaType.APPLICATION_JSON_VALUE)
    ResponseEntity<String> publish(@PathVariable UUID operator, @RequestBody String json, Principal staff)
            throws InvalidProtocolBufferException {
        operators.requireOperator(operator);
        var request = PublishOfferRequest.newBuilder();
        try {
            JsonFormat.parser().merge(json, request);
        }
        catch (InvalidProtocolBufferException error) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid offer data.");
        }
        return OperationsController.protobuf(catalog.publish(operator, request.build(), staff.getName()));
    }

    @PutMapping("/operators/{operator}/offers/{offerKey}")
    ResponseEntity<String> availability(@PathVariable UUID operator, @PathVariable String offerKey,
            @RequestBody Availability availability, Principal staff) throws InvalidProtocolBufferException {
        operators.requireOperator(operator);
        if (availability.enabled() == null || !OfferCatalog.validKey(offerKey)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Provide an offer key and availability.");
        }
        return OperationsController
            .protobuf(catalog.setEnabled(operator, offerKey, availability.enabled(), staff.getName()));
    }

}
