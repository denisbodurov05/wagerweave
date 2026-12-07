package com.wagerweave.rgs.operations.controllers;

import com.wagerweave.rgs.limits.api.WagerLimits;
import com.wagerweave.rgs.operations.repositories.OperationsReadRepository;
import com.wagerweave.rgs.wallet.api.PromotionGrants;
import java.security.Principal;
import java.util.List;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/internal/operations/operators/{operator}")
@ConditionalOnProperty(name = "rgs.operations.enabled", havingValue = "true")
class PolicyOperationsController {

    private final OperationsReadRepository operators;

    private final WagerLimits limits;

    private final PromotionGrants promotions;

    PolicyOperationsController(OperationsReadRepository operators, WagerLimits limits, PromotionGrants promotions) {
        this.operators = operators;
        this.limits = limits;
        this.promotions = promotions;
    }

    @GetMapping("/limits")
    List<WagerLimits.Rule> limits(@PathVariable UUID operator, @RequestParam(defaultValue = "") String game,
            @RequestParam(defaultValue = "") String playerReference) {
        operators.requireOperator(operator);
        OperationsController.requireGameFilter(game);
        return limits.list(operator, game, playerReference);
    }

    @PutMapping("/limits")
    WagerLimits.Rule saveLimit(@PathVariable UUID operator, @RequestBody WagerLimits.Change change, Principal staff) {
        return limits.save(operator, change, staff.getName());
    }

    @GetMapping("/promotions")
    PromotionGrants.Page promotions(@PathVariable UUID operator, @RequestParam(defaultValue = "") String game,
            @RequestParam(defaultValue = "") String playerReference, @RequestParam(required = false) UUID before) {
        operators.requireOperator(operator);
        OperationsController.requireGameFilter(game);
        return promotions.list(operator, game, playerReference, before);
    }

    @PostMapping("/promotions")
    PromotionGrants.Grant credit(@PathVariable UUID operator, @RequestBody PromotionGrants.Credit credit,
            Principal staff) {
        return promotions.credit(operator, credit, staff.getName());
    }

}
