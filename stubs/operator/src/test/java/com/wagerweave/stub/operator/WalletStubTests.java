package com.wagerweave.stub.operator;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import static com.wagerweave.stub.operator.WalletStub.Operation.*;
import static com.wagerweave.stub.operator.WalletStub.TransactionStatus.*;
import static org.junit.jupiter.api.Assertions.*;

class WalletStubTests {

    @Test
    void committedDebitCanBeLookedUpAndRetriedAfterLosingItsResponse() {
        var operator = new MockOperatorController(new WalletStub(), "http://127.0.0.1:8081", "http://127.0.0.1:8081",
                "", "test-wallet-token", false);
        String authorization = "Bearer test-wallet-token";
        var debit = new WalletStub.TransactionRequest("tx-debit", "round-1", "player-a", "USD", DEBIT, 250L);
        assertEquals(HttpStatus.UNAUTHORIZED,
                assertThrows(ResponseStatusException.class, () -> operator.transact(debit, "", false)).getStatusCode());
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, operator.transact(debit, authorization, true).getStatusCode());
        var committed = operator.transaction("tx-debit", authorization);
        assertEquals(APPLIED, committed.status());
        assertEquals(999_750, committed.balanceAfterMinor());
        assertEquals(committed, operator.transact(debit, authorization, true).getBody());
        assertEquals(999_750, operator.balance("player-a", authorization).balanceMinor());
        assertEquals(1_000_000, operator.balance("player-b", authorization).balanceMinor());

        var changed = new WalletStub.TransactionRequest("tx-debit", "round-1", "player-a", "USD", DEBIT, 300L);
        assertEquals(HttpStatus.CONFLICT,
                assertThrows(ResponseStatusException.class, () -> operator.transact(changed, authorization, false))
                    .getStatusCode());
        var refund = new WalletStub.TransactionRequest("tx-refund", "round-1", "player-a", "USD", REFUND, 250L);
        var refunded = operator.transact(refund, authorization, false).getBody();
        assertNotNull(refunded);
        assertEquals(1_000_000, refunded.balanceAfterMinor());
        assertEquals(refunded, operator.transact(refund, authorization, false).getBody());
        var credit = new WalletStub.TransactionRequest("tx-credit", "round-1", "player-a", "USD", CREDIT, 500L);
        assertEquals(HttpStatus.CONFLICT,
                assertThrows(ResponseStatusException.class, () -> operator.transact(credit, authorization, false))
                    .getStatusCode());
    }

}
