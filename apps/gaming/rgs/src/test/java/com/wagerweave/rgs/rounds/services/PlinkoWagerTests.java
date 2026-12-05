package com.wagerweave.rgs.rounds.services;

import com.google.protobuf.UnknownFieldSet;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import plinko.v1.Plinko.Ball;
import plinko.v1.Plinko.Board;
import plinko.v1.Plinko.DropOptions;
import plinko.v1.Plinko.DropResponse;
import plinko.v1.Plinko.Paytable;
import plinko.v1.Plinko.Risk;
import rgs.v1.Rgs.RoundSummary;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class PlinkoWagerTests {

    private static final List<Boolean> CENTER_PATH = List.of(true, false, true, false, true, false, true, false);

    private static final Board BOARD = Board.newBuilder()
        .setRows(8)
        .setRisk(Risk.RISK_LOW)
        .setMathVersion("test-plinko")
        .setMathFingerprint("pinned-fingerprint")
        .addAllMultipliersHundredths(List.of(500, 300, 150, 100, 55, 100, 150, 300, 500))
        .build();

    private static final List<Integer> HIGH_MULTIPLIERS = List.of(2500, 400, 180, 90, 15, 90, 180, 400, 2500);

    private static final Board RELEASE = BOARD.toBuilder()
        .addPaytables(Paytable.newBuilder()
            .setRows(8)
            .setRisk(Risk.RISK_LOW)
            .addAllMultipliersHundredths(BOARD.getMultipliersHundredthsList()))
        .addPaytables(Paytable.newBuilder()
            .setRows(9)
            .setRisk(Risk.RISK_HIGH)
            .addAllMultipliersHundredths(List.of(5000, 300, 150, 90, 35, 35, 90, 150, 300, 5000)))
        .addPaytables(
                Paytable.newBuilder().setRows(8).setRisk(Risk.RISK_HIGH).addAllMultipliersHundredths(HIGH_MULTIPLIERS))
        .build();

    private static final DropOptions TWO_BALLS = DropOptions.newBuilder()
        .setRows(8)
        .setRisk(Risk.RISK_LOW)
        .setBalls(2)
        .build();

    private static final RoundSummary ACCEPTED_BATCH = RoundSummary.newBuilder()
        .setBaseBetMinor(50)
        .setWagerMinor(100)
        .setPlinkoOptions(TWO_BALLS)
        .build();

    // At 0.55x a 50-cent bet pays 27 or 28 cents after stochastic rounding.
    private static final Ball FIRST_BALL = Ball.newBuilder()
        .setBucket(4)
        .addAllRightSteps(CENTER_PATH)
        .setPayoutMinor(27)
        .build();

    private static final DropResponse BATCH_RESULT = DropResponse.newBuilder()
        .setBetMinor(50)
        .setBoard(BOARD)
        .addBalls(FIRST_BALL)
        .addBalls(FIRST_BALL.toBuilder().setPayoutMinor(28))
        .setPayoutMinor(55)
        .build();

    @Test
    void canonicalOptionsIgnoreUnknownFieldsOnRetry() {
        var received = TWO_BALLS.toBuilder()
            .setUnknownFields(UnknownFieldSet.newBuilder()
                .addField(9, UnknownFieldSet.Field.newBuilder().addVarint(1).build())
                .build())
            .build();

        assertEquals(TWO_BALLS, PlinkoWager.canonical(received));
    }

    @ParameterizedTest
    @ValueSource(ints = { 1, 2, 5, 10 })
    void selectsPinnedPaytableByRowsAndRisk(int balls) {
        var options = TWO_BALLS.toBuilder().setRisk(Risk.RISK_HIGH).setBalls(balls).build();
        var expected = BOARD.toBuilder()
            .setRisk(Risk.RISK_HIGH)
            .clearMultipliersHundredths()
            .addAllMultipliersHundredths(HIGH_MULTIPLIERS)
            .build();

        assertEquals(expected, PlinkoWager.selectedBoard(RELEASE, options));
    }

    @Test
    void preservesTheDefaultBoardForLegacyWagers() {
        assertEquals(BOARD, PlinkoWager.selectedBoard(RELEASE, null));
    }

    @ParameterizedTest
    @CsvSource({ "8, RISK_LOW, 3", "10, RISK_HIGH, 2", "8, RISK_MEDIUM, 2" })
    void rejectsUnsupportedOfferConfigurations(int rows, Risk risk, int balls) {
        var options = DropOptions.newBuilder().setRows(rows).setRisk(risk).setBalls(balls).build();

        var error = assertThrows(StatusRuntimeException.class, () -> PlinkoWager.selectedBoard(RELEASE, options));

        assertEquals(Status.Code.INVALID_ARGUMENT, error.getStatus().getCode());
    }

    @ParameterizedTest
    @ValueSource(longs = { 27, 28 })
    void acceptsBothRoundingOutcomesForLegacySingleBall(long payout) {
        var accepted = RoundSummary.newBuilder().setBaseBetMinor(50).setWagerMinor(50).build();
        var legacy = DropResponse.newBuilder()
            .setBetMinor(50)
            .setBoard(BOARD)
            .setBucket(4)
            .addAllRightSteps(CENTER_PATH)
            .setPayoutMinor(payout)
            .build();

        assertDoesNotThrow(() -> PlinkoWager.verifyPayout(accepted, legacy));
    }

    @Test
    void acceptsBatchTotalWithIndividuallyRoundedBalls() {
        assertDoesNotThrow(() -> PlinkoWager.verifyPayout(ACCEPTED_BATCH, BATCH_RESULT));
    }

    @Test
    void rejectsBatchWithAnIncorrectChargedStake() {
        var accepted = ACCEPTED_BATCH.toBuilder().setWagerMinor(50).build();

        assertThrows(IllegalStateException.class, () -> PlinkoWager.verifyPayout(accepted, BATCH_RESULT));
    }

    @Test
    void rejectsBetOutsideTheTenCentIncrement() {
        var accepted = ACCEPTED_BATCH.toBuilder().setBaseBetMinor(51).setWagerMinor(102).build();
        var result = BATCH_RESULT.toBuilder().setBetMinor(51).build();

        assertThrows(IllegalStateException.class, () -> PlinkoWager.verifyPayout(accepted, result));
    }

    @Test
    void rejectsBatchWithFewerBallsThanPurchased() {
        var result = BATCH_RESULT.toBuilder().removeBalls(1).setPayoutMinor(27).build();

        assertThrows(IllegalStateException.class, () -> PlinkoWager.verifyPayout(ACCEPTED_BATCH, result));
    }

    @Test
    void rejectsPathThatSkipsARow() {
        var shortPath = FIRST_BALL.toBuilder().clearRightSteps().addAllRightSteps(CENTER_PATH.subList(0, 7));
        var result = BATCH_RESULT.toBuilder().setBalls(0, shortPath).build();

        assertThrows(IllegalStateException.class, () -> PlinkoWager.verifyPayout(ACCEPTED_BATCH, result));
    }

    @Test
    void rejectsBucketThatDoesNotMatchThePath() {
        var wrongBucket = FIRST_BALL.toBuilder().setBucket(5).setPayoutMinor(50);
        var result = BATCH_RESULT.toBuilder().setBalls(0, wrongBucket).setPayoutMinor(78).build();

        assertThrows(IllegalStateException.class, () -> PlinkoWager.verifyPayout(ACCEPTED_BATCH, result));
    }

    @ParameterizedTest
    @ValueSource(longs = { 26, 29 })
    void rejectsBallPayoutOutsideTheRoundingBounds(long payout) {
        var result = BATCH_RESULT.toBuilder()
            .setBalls(0, FIRST_BALL.toBuilder().setPayoutMinor(payout))
            .setPayoutMinor(payout + 28)
            .build();

        assertThrows(IllegalStateException.class, () -> PlinkoWager.verifyPayout(ACCEPTED_BATCH, result));
    }

    @Test
    void rejectsTotalThatDoesNotMatchTheBallPayouts() {
        var result = BATCH_RESULT.toBuilder().setPayoutMinor(56).build();

        assertThrows(IllegalStateException.class, () -> PlinkoWager.verifyPayout(ACCEPTED_BATCH, result));
    }

}
