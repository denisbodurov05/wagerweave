package com.wagerweave.rgs.operations.controllers;

import com.google.protobuf.InvalidProtocolBufferException;
import com.google.protobuf.Message;
import com.google.protobuf.util.JsonFormat;
import com.wagerweave.rgs.audit.api.OperatorAudit;
import com.wagerweave.rgs.catalog.api.OfferCatalog;
import com.wagerweave.rgs.operations.repositories.OperationsReadRepository;
import com.wagerweave.rgs.operations.repositories.OperationsReadRepository.Day;
import com.wagerweave.rgs.operations.repositories.OperationsReadRepository.Operator;
import com.wagerweave.rgs.operations.repositories.OperationsReadRepository.Overview;
import com.wagerweave.rgs.rounds.api.RoundHistory;
import java.util.List;
import java.util.Map;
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
@RequestMapping("/internal/operations")
@ConditionalOnProperty(name = "rgs.operations.enabled", havingValue = "true")
class OperationsController {

    private static final Set<String> GAMES = Set.of("", "tumble", "plinko", "mines", "spire", "blackjack", "hilo",
            "wheel", "shell");

    private static final JsonFormat.Printer PROTO_JSON = JsonFormat.printer().omittingInsignificantWhitespace();

    private final OperationsReadRepository read;

    private final OfferCatalog offers;

    private final RoundHistory rounds;

    private final OperatorAudit audit;

    private final JsonMapper json;

    OperationsController(OperationsReadRepository read, OfferCatalog offers, RoundHistory rounds, OperatorAudit audit,
            JsonMapper json) {
        this.read = read;
        this.offers = offers;
        this.rounds = rounds;
        this.audit = audit;
        this.json = json;
    }

    record RoundDetail(Operator operator, JsonNode detail) {
    }

    @GetMapping("/readyz")
    ResponseEntity<Map<String, Boolean>> readiness() {
        boolean ok = read.ready();
        return ResponseEntity.status(ok ? 200 : 503).body(Map.of("ok", ok));
    }

    @GetMapping("/overview")
    Overview overview() {
        return read.overview();
    }

    @GetMapping("/overview/performance")
    List<Day> performance(@RequestParam(defaultValue = "30") int days, @RequestParam(defaultValue = "") String game,
            @RequestParam(required = false) UUID operator) {
        if (days < 1 || days > 90) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a period between 1 and 90 days.");
        }
        requireGameFilter(game);
        if (operator != null) {
            read.requireOperator(operator);
        }
        return read.performance(days, game, operator);
    }

    @GetMapping("/operators")
    List<Operator> operators() {
        return read.operators();
    }

    @GetMapping("/operators/{operatorId}/offers")
    ResponseEntity<String> offers(@PathVariable UUID operatorId, @RequestParam(defaultValue = "") String game)
            throws InvalidProtocolBufferException {
        read.requireOperator(operatorId);
        requireGameFilter(game);
        ListOffersResponse.Builder result = ListOffersResponse.newBuilder();
        offers.list(operatorId)
            .stream()
            .filter(offer -> game.isEmpty() || offer.getGame().equals(game))
            .forEach(result::addOffers);
        return protobuf(result.build());
    }

    @GetMapping("/operators/{operatorId}/rounds")
    ResponseEntity<String> rounds(@PathVariable UUID operatorId, @RequestParam(defaultValue = "") String game,
            @RequestParam(defaultValue = "") String playerReference, @RequestParam(defaultValue = "") String before,
            @RequestParam(defaultValue = "25") int limit) throws InvalidProtocolBufferException {
        read.requireOperator(operatorId);
        requireGameFilter(game);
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
        read.requireOperator(operatorId);
        return protobuf(audit.list(operatorId, limit, before));
    }

    static void requireGameFilter(String game) {
        if (!GAMES.contains(game)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown game.");
        }
    }

    static ResponseEntity<String> protobuf(Message message) throws InvalidProtocolBufferException {
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_JSON).body(PROTO_JSON.print(message));
    }

}
