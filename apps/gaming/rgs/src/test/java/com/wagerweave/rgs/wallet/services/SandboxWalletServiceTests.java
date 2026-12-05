package com.wagerweave.rgs.wallet.services;

import com.wagerweave.rgs.wallet.api.Wallet.Debit;
import com.wagerweave.rgs.wallet.enums.WalletEntryKind;
import com.wagerweave.rgs.wallet.repositories.WalletRepository;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

class SandboxWalletServiceTests {

    private static final UUID OPERATOR = new UUID(0, 1);

    private static final UUID PLAYER = new UUID(0, 2);

    private static final UUID ROUND = new UUID(0, 3);

    private final WalletRepository ledger = mock(WalletRepository.class);

    private final SandboxWalletService wallet = new SandboxWalletService(ledger);

    @Test
    void recordsTheOpeningBalanceOnlyWhenTheAccountIsCreated() {
        when(ledger.open(OPERATOR, PLAYER, 1_000_000)).thenReturn(true, false);

        wallet.open(OPERATOR, PLAYER);
        wallet.open(OPERATOR, PLAYER);

        var writes = inOrder(ledger);
        writes.verify(ledger).open(OPERATOR, PLAYER, 1_000_000);
        writes.verify(ledger)
            .append(OPERATOR, PLAYER, null, "opening:" + PLAYER, WalletEntryKind.OPENING, 1_000_000, 1_000_000);
        writes.verify(ledger).open(OPERATOR, PLAYER, 1_000_000);
        verifyNoMoreInteractions(ledger);
    }

    @Test
    void recordsSuccessfulDebitAsANegativeRoundEntry() {
        when(ledger.adjustBalance(OPERATOR, PLAYER, -250)).thenReturn(Optional.of(750L));

        assertEquals(new Debit(true, 750), wallet.debit(OPERATOR, PLAYER, ROUND, 250));

        var writes = inOrder(ledger);
        writes.verify(ledger).adjustBalance(OPERATOR, PLAYER, -250);
        writes.verify(ledger).append(OPERATOR, PLAYER, ROUND, ROUND + ":debit", WalletEntryKind.DEBIT, -250, 750);
        verifyNoMoreInteractions(ledger);
    }

    @Test
    void reportsTheCurrentBalanceWithoutPostingADeclinedDebit() {
        when(ledger.adjustBalance(OPERATOR, PLAYER, -250)).thenReturn(Optional.empty());
        when(ledger.balance(OPERATOR, PLAYER)).thenReturn(200L);

        assertEquals(new Debit(false, 200), wallet.debit(OPERATOR, PLAYER, ROUND, 250));

        verify(ledger).adjustBalance(OPERATOR, PLAYER, -250);
        verify(ledger).balance(OPERATOR, PLAYER);
        verifyNoMoreInteractions(ledger);
    }

    @Test
    void recordsPayoutAsAPositiveCredit() {
        when(ledger.adjustBalance(OPERATOR, PLAYER, 400)).thenReturn(Optional.of(1_150L));

        assertEquals(1_150, wallet.credit(OPERATOR, PLAYER, ROUND, 400));

        verify(ledger).append(OPERATOR, PLAYER, ROUND, ROUND + ":credit", WalletEntryKind.CREDIT, 400, 1_150);
    }

    @Test
    void recordsRefundWithItsOwnEntryTypeAndReference() {
        when(ledger.adjustBalance(OPERATOR, PLAYER, 250)).thenReturn(Optional.of(1_000L));

        assertEquals(1_000, wallet.rollback(OPERATOR, PLAYER, ROUND, 250));

        verify(ledger).append(OPERATOR, PLAYER, ROUND, ROUND + ":rollback", WalletEntryKind.ROLLBACK, 250, 1_000);
    }

    @Test
    void recordsPromotionUnderTheGrantReference() {
        var grant = new UUID(0, 4);
        when(ledger.adjustBalance(OPERATOR, PLAYER, 500)).thenReturn(Optional.of(1_500L));

        wallet.promotionalCredit(OPERATOR, PLAYER, grant, 500);

        verify(ledger).append(OPERATOR, PLAYER, null, "promotion:" + grant, WalletEntryKind.PROMOTION, 500, 1_500);
    }

    @ParameterizedTest
    @ValueSource(longs = { 0, -1 })
    void rejectsNonPositiveRoundTransactionsBeforeAccessingTheLedger(long amount) {
        assertThrows(IllegalArgumentException.class, () -> wallet.debit(OPERATOR, PLAYER, ROUND, amount));
        assertThrows(IllegalArgumentException.class, () -> wallet.credit(OPERATOR, PLAYER, ROUND, amount));
        assertThrows(IllegalArgumentException.class, () -> wallet.rollback(OPERATOR, PLAYER, ROUND, amount));

        verifyNoInteractions(ledger);
    }

}
