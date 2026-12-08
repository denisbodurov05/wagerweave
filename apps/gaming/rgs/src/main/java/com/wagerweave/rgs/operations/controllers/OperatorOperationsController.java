package com.wagerweave.rgs.operations.controllers;

import com.wagerweave.rgs.auth.api.OperatorCredentials;
import com.wagerweave.rgs.operations.repositories.OperationsReadRepository;
import com.wagerweave.rgs.operations.repositories.OperationsReadRepository.Operator;
import com.wagerweave.rgs.operations.repositories.StaffRecordRepository;
import com.wagerweave.rgs.operations.repositories.StaffRecordRepository.Page;
import com.wagerweave.rgs.operations.repositories.StaffRecordRepository.Player;
import com.wagerweave.rgs.operations.repositories.StaffRecordRepository.Transaction;
import com.wagerweave.rgs.sessions.api.PlayerSessions;
import java.security.Principal;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/internal/operations/operators")
@ConditionalOnProperty(name = "rgs.operations.enabled", havingValue = "true")
class OperatorOperationsController {

    private static final Pattern ROUND_ID = Pattern.compile("[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}",
            Pattern.CASE_INSENSITIVE);

    private final OperationsReadRepository operators;

    private final StaffRecordRepository records;

    private final OperatorCredentials credentials;

    private final PlayerSessions sessions;

    OperatorOperationsController(OperationsReadRepository operators, StaffRecordRepository records,
            OperatorCredentials credentials, PlayerSessions sessions) {
        this.operators = operators;
        this.records = records;
        this.credentials = credentials;
        this.sessions = sessions;
    }

    record Provision(String key, String credential) {
    }

    record Revoke(String playerReference) {
    }

    record Revocation(int revokedCount) {
    }

    @PostMapping
    Operator provision(@RequestBody Provision request, Principal staff) {
        return operators
            .requireOperator(credentials.provisionSandbox(request.key(), request.credential(), staff.getName()));
    }

    @GetMapping("/{operator}/players")
    Page<Player> players(@PathVariable UUID operator, @RequestParam(defaultValue = "") String search,
            @RequestParam(defaultValue = "") String after) {
        operators.requireOperator(operator);
        requireFilter(search, 128);
        requireFilter(after, 128);
        return records.players(operator, search, after);
    }

    @PostMapping("/{operator}/players/revoke-sessions")
    Revocation revoke(@PathVariable UUID operator, @RequestBody Revoke request, Principal staff) {
        operators.requireOperator(operator);
        return new Revocation(sessions.revokePlayerSessions(operator,
                request.playerReference() == null ? "" : request.playerReference(), staff.getName()));
    }

    @GetMapping("/{operator}/transactions")
    Page<Transaction> transactions(@PathVariable UUID operator, @RequestParam(defaultValue = "") String playerReference,
            @RequestParam(defaultValue = "") String roundId, @RequestParam(defaultValue = "") String before) {
        operators.requireOperator(operator);
        requireFilter(playerReference, 128);
        requireFilter(before, 128);
        if (!roundId.isEmpty() && !ROUND_ID.matcher(roundId).matches()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid round ID.");
        }
        return records.transactions(operator, playerReference, roundId.isEmpty() ? null : UUID.fromString(roundId),
                before);
    }

    private static void requireFilter(String value, int maximum) {
        if (value.length() > maximum || value.codePoints().anyMatch(Character::isISOControl)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid search or cursor.");
        }
    }

}
