package com.wagerweave.rgs.wallet.seamless;

import com.wagerweave.rgs.wallet.api.Wallet.Debit;
import com.wagerweave.rgs.wallet.enums.WalletEntryKind;
import com.wagerweave.rgs.wallet.seamless.SeamlessWallet.TransactionRequest;
import com.wagerweave.rgs.wallet.seamless.SeamlessWallet.TransactionResponse;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class SeamlessWalletTests {

    private static final String ROUND = "00000000-0000-4000-8000-000000000001";

    private static final TransactionRequest CREDIT = new TransactionRequest(ROUND + ":credit", ROUND, "test-player",
            "USD", "CREDIT", 300);

    private static final TransactionRequest DEBIT = new TransactionRequest(ROUND + ":debit", ROUND, "test-player",
            "USD", "DEBIT", 200);

    @Test
    void acceptsAnAppliedResponseOnlyForTheOriginalTransaction() {
        var response = new TransactionResponse(CREDIT, "APPLIED", 1_100L);

        assertEquals(new Debit(true, 1_100), SeamlessWallet.confirm(CREDIT, WalletEntryKind.CREDIT, response));
    }

    @Test
    void leavesACreditUnconfirmedWhenTheOperatorEchoesADifferentAmount() {
        var changed = new TransactionRequest(CREDIT.transactionId(), ROUND, CREDIT.playerReference(), CREDIT.currency(),
                CREDIT.operation(), 301);

        assertUnconfirmed(new TransactionResponse(changed, "APPLIED", 1_101L));
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(longs = -1)
    void leavesACreditUnconfirmedWhenTheOperatorOmitsOrReturnsAnInvalidBalance(Long balance) {
        assertUnconfirmed(new TransactionResponse(CREDIT, "APPLIED", balance));
    }

    @Test
    void treatsInsufficientFundsAsAConfirmedDebitDecline() {
        var response = new TransactionResponse(DEBIT, "INSUFFICIENT_FUNDS", 150L);

        assertEquals(new Debit(false, 150), SeamlessWallet.confirm(DEBIT, WalletEntryKind.DEBIT, response));
    }

    @ParameterizedTest
    @ValueSource(strings = { "INSUFFICIENT_FUNDS", "PENDING" })
    void leavesACreditUnconfirmedUntilTheOperatorAppliesIt(String status) {
        assertUnconfirmed(new TransactionResponse(CREDIT, status, 150L));
    }

    @Test
    void leavesACreditUnconfirmedAfterAnEmptyReply() {
        assertUnconfirmed(null);
    }

    private static void assertUnconfirmed(TransactionResponse response) {
        var error = assertThrows(StatusRuntimeException.class,
                () -> SeamlessWallet.confirm(CREDIT, WalletEntryKind.CREDIT, response));
        assertEquals(Status.Code.UNAVAILABLE, error.getStatus().getCode());
    }

}
