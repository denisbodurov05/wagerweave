package com.wagerweave.rgs.backoffice.controllers;

import com.google.protobuf.InvalidProtocolBufferException;
import com.google.protobuf.Message;
import com.google.protobuf.util.JsonFormat;
import com.wagerweave.rgs.audit.api.OperatorAudit;
import com.wagerweave.rgs.backoffice.repositories.BackofficeReadRepository;
import com.wagerweave.rgs.backoffice.repositories.BackofficeReadRepository.Operator;
import com.wagerweave.rgs.backoffice.repositories.BackofficeReadRepository.Overview;
import com.wagerweave.rgs.catalog.api.OfferCatalog;
import com.wagerweave.rgs.rounds.api.RoundHistory;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import rgs.v1.Rgs.ListOffersResponse;
import rgs.v1.Rgs.ListOperatorRoundsResponse;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@RestController
@RequestMapping("/api/backoffice")
@ConditionalOnProperty(name = "rgs.backoffice.enabled", havingValue = "true")
class BackofficeController {

    private static final Set<String> GAMES = Set.of("", "tumble", "plinko", "mines", "spire");

    private static final JsonFormat.Printer PROTO_JSON = JsonFormat.printer().omittingInsignificantWhitespace();

    private final BackofficeReadRepository read;

    private final OfferCatalog offers;

    private final RoundHistory rounds;

    private final OperatorAudit audit;

    private final JsonMapper json;

    BackofficeController(BackofficeReadRepository read, OfferCatalog offers, RoundHistory rounds, OperatorAudit audit,
            JsonMapper json) {
        this.read = read;
        this.offers = offers;
        this.rounds = rounds;
        this.audit = audit;
        this.json = json;
    }

    record RoundDetail(Operator operator, JsonNode detail) {
    }

    @GetMapping("/overview")
    Overview overview() {
        return read.overview();
    }

    @GetMapping("/operators")
    List<Operator> operators() {
        return read.operators();
    }

    @GetMapping("/operators/{operatorId}/offers")
    ResponseEntity<String> offers(@PathVariable UUID operatorId) throws InvalidProtocolBufferException {
        requireOperator(operatorId);
        return protobuf(ListOffersResponse.newBuilder().addAllOffers(offers.list(operatorId)).build());
    }

    @GetMapping("/operators/{operatorId}/rounds")
    ResponseEntity<String> rounds(@PathVariable UUID operatorId, @RequestParam(defaultValue = "") String game,
            @RequestParam(defaultValue = "") String playerReference, @RequestParam(defaultValue = "") String before,
            @RequestParam(defaultValue = "25") int limit) throws InvalidProtocolBufferException {
        requireOperator(operatorId);
        if (!GAMES.contains(game)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown game.");
        }
        var page = rounds.list(operatorId, null, playerReference, game, before, limit);
        return protobuf(ListOperatorRoundsResponse.newBuilder()
            .addAllRounds(page.rounds())
            .setNextBeforeRoundId(page.nextCursor())
            .build());
    }

    @GetMapping("/rounds/{roundId}")
    RoundDetail round(@PathVariable UUID roundId) throws InvalidProtocolBufferException {
        Operator operator = read.operatorForRound(roundId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Round not found."));
        return new RoundDetail(operator,
                json.readTree(PROTO_JSON.print(rounds.operatorRound(operator.id(), roundId.toString()))));
    }

    @GetMapping("/operators/{operatorId}/audit")
    ResponseEntity<String> audit(@PathVariable UUID operatorId, @RequestParam(defaultValue = "0") long before,
            @RequestParam(defaultValue = "25") int limit) throws InvalidProtocolBufferException {
        requireOperator(operatorId);
        return protobuf(audit.list(operatorId, limit, before));
    }

    private void requireOperator(UUID id) {
        read.operator(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Operator not found."));
    }

    private static ResponseEntity<String> protobuf(Message message) throws InvalidProtocolBufferException {
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_JSON).body(PROTO_JSON.print(message));
    }

}
