package com.wagerweave.backoffice.operators.controllers;

import com.wagerweave.backoffice.operators.api.Operator;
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
@RequestMapping("/api/backoffice/operators")
class StaffOperatorsController {

    private final RgsOperations rgs;

    StaffOperatorsController(RgsOperations rgs) {
        this.rgs = rgs;
    }

    record Provision(String key, String credential) {
    }

    record Player(UUID id, String reference, String balanceMinor, OffsetDateTime lastRoundAt) {
    }

    record PlayerPage(List<Player> rows, String cursor) {
    }

    record Revoke(String playerReference) {
    }

    record Revocation(int revokedCount) {
    }

    record Transaction(String reference, String playerReference, UUID roundId, String kind, String amountMinor,
            String balanceAfterMinor, String state, OffsetDateTime createdAt) {
    }

    record TransactionPage(List<Transaction> rows, String cursor) {
    }

    @GetMapping
    Operator[] operators() {
        return rgs.read("/operators", Operator[].class);
    }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    Operator provision(@RequestBody Provision request, Principal staff) {
        return rgs.write(HttpMethod.POST, "/operators", request, staff.getName(), Operator.class);
    }

    @GetMapping("/{operator}/players")
    PlayerPage players(@PathVariable UUID operator, @RequestParam(defaultValue = "") String search,
            @RequestParam(defaultValue = "") String after) {
        return rgs.read("/operators/{operator}/players?search={search}&after={after}", PlayerPage.class, operator,
                search, after);
    }

    @PostMapping(value = "/{operator}/players/revoke-sessions", consumes = MediaType.APPLICATION_JSON_VALUE)
    Revocation revoke(@PathVariable UUID operator, @RequestBody Revoke request, Principal staff) {
        return rgs.write(HttpMethod.POST, "/operators/{operator}/players/revoke-sessions", request, staff.getName(),
                Revocation.class, operator);
    }

    @GetMapping("/{operator}/transactions")
    TransactionPage transactions(@PathVariable UUID operator, @RequestParam(defaultValue = "") String playerReference,
            @RequestParam(defaultValue = "") String roundId, @RequestParam(defaultValue = "") String before) {
        return rgs.read(
                "/operators/{operator}/transactions?playerReference={playerReference}&roundId={roundId}&before={before}",
                TransactionPage.class, operator, playerReference, roundId, before);
    }

}
