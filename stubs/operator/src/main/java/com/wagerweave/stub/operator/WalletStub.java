package com.wagerweave.stub.operator;

import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
class WalletStub {

    private static final long OPENING_BALANCE = 1_000_000;

    private static final Pattern ID = Pattern.compile("[A-Za-z0-9_:.~-]{1,128}");

    private final Map<String, Long> balances = new HashMap<>();

    private final Map<String, TransactionResponse> transactions = new HashMap<>();

    private final Map<String, Round> rounds = new HashMap<>();

    synchronized BalanceResponse balance(String player) {
        requirePlayer(player);
        return new BalanceResponse(player, "USD", balances.getOrDefault(player, OPENING_BALANCE));
    }

    synchronized TransactionResponse find(String transactionId) {
        requireId(transactionId);
        var result = transactions.get(transactionId);
        if (result == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown transaction");
        }
        return result;
    }

    synchronized WriteResult apply(TransactionRequest request) {
        requireId(request.transactionId());
        requireId(request.roundId());
        requirePlayer(request.playerReference());
        if (!"USD".equals(request.currency()) || request.operation() == null || request.amountMinor() == null
                || request.amountMinor() < 0
                || (request.operation() != Operation.CREDIT && request.amountMinor() == 0)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Supply a USD transaction with a valid amount");
        }

        var existing = transactions.get(request.transactionId());
        if (existing != null) {
            if (!existing.transaction().equals(request)) {
                throw conflict("Transaction ID already has different details");
            }
            return new WriteResult(existing, false);
        }

        long balance = balances.getOrDefault(request.playerReference(), OPENING_BALANCE);
        var round = rounds.get(request.roundId());
        var status = TransactionStatus.APPLIED;
        if (request.operation() == Operation.DEBIT) {
            if (round != null) {
                throw conflict("Round already has a debit attempt");
            }
            if (request.amountMinor() > balance) {
                status = TransactionStatus.INSUFFICIENT_FUNDS;
            }
            else {
                balance -= request.amountMinor();
            }
        }
        else {
            if (round == null || round.debit().status() != TransactionStatus.APPLIED || round.settled()
                    || !round.debit().transaction().playerReference().equals(request.playerReference())) {
                throw conflict("Round has no unsettled debit for this player");
            }
            if (request.operation() == Operation.REFUND
                    && !round.debit().transaction().amountMinor().equals(request.amountMinor())) {
                throw conflict("Refund must match the debit amount");
            }
            try {
                balance = Math.addExact(balance, request.amountMinor());
            }
            catch (ArithmeticException error) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Resulting balance is too large");
            }
        }

        var result = new TransactionResponse(request, status, balance);
        transactions.put(request.transactionId(), result);
        rounds.put(request.roundId(),
                request.operation() == Operation.DEBIT ? new Round(result, false) : new Round(round.debit(), true));
        balances.put(request.playerReference(), balance);
        return new WriteResult(result, true);
    }

    private static void requireId(String value) {
        if (value == null || !ID.matcher(value).matches()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid identifier");
        }
    }

    private static void requirePlayer(String value) {
        if (value == null || value.isEmpty() || value.getBytes(StandardCharsets.UTF_8).length > 128
                || !value.equals(value.strip()) || value.codePoints().anyMatch(Character::isISOControl)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid player reference");
        }
    }

    private static ResponseStatusException conflict(String message) {
        return new ResponseStatusException(HttpStatus.CONFLICT, message);
    }

    enum Operation {

        DEBIT, CREDIT, REFUND

    }

    enum TransactionStatus {

        APPLIED, INSUFFICIENT_FUNDS

    }

    record BalanceResponse(String playerReference, String currency, long balanceMinor) {
    }

    record TransactionRequest(String transactionId, String roundId, String playerReference, String currency,
            Operation operation, Long amountMinor) {
    }

    record TransactionResponse(TransactionRequest transaction, TransactionStatus status, long balanceAfterMinor) {
    }

    record WriteResult(TransactionResponse result, boolean created) {
    }

    private record Round(TransactionResponse debit, boolean settled) {
    }

}
