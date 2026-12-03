package com.wagerweave.rgs.rounds.services;

import io.grpc.Status;
import java.util.List;
import plinko.v1.Plinko.Board;
import plinko.v1.Plinko.DropOptions;
import plinko.v1.Plinko.DropResponse;
import rgs.v1.Rgs.RoundSummary;

final class PlinkoWager {

    private PlinkoWager() {
    }

    static DropOptions canonical(DropOptions options) {
        return DropOptions.newBuilder()
            .setRows(options.getRows())
            .setRiskValue(options.getRiskValue())
            .setBalls(options.getBalls())
            .build();
    }

    static Board selectedBoard(Board release, DropOptions options) {
        var board = release.toBuilder().clearPaytables();
        if (options == null) {
            return board.build();
        }
        if (options.getBalls() == 1 || options.getBalls() == 2 || options.getBalls() == 5 || options.getBalls() == 10) {
            for (var table : release.getPaytablesList()) {
                if (table.getRows() == options.getRows() && table.getRiskValue() == options.getRiskValue()) {
                    return board.setRows(table.getRows())
                        .setRisk(table.getRisk())
                        .clearMultipliersHundredths()
                        .addAllMultipliersHundredths(table.getMultipliersHundredthsList())
                        .build();
                }
            }
        }
        throw Status.INVALID_ARGUMENT.withDescription("unsupported Plinko configuration for this offer")
            .asRuntimeException();
    }

    static void verifyPayout(RoundSummary accepted, DropResponse drop) {
        int count = accepted.hasPlinkoOptions() ? accepted.getPlinkoOptions().getBalls() : 1;
        long bet = drop.getBetMinor();
        if (bet <= 0 || bet % 10 != 0 || Math.multiplyExact(bet, count) != accepted.getWagerMinor()
                || drop.getBallsCount() != (accepted.hasPlinkoOptions() ? count : 0)) {
            throw new IllegalStateException("Plinko result has an incorrect stake or ball count");
        }
        long total = 0;
        if (drop.getBallsCount() == 0) {
            verifyBall(drop.getBoard(), bet, drop.getBucket(), drop.getRightStepsList(), drop.getPayoutMinor());
            return;
        }
        for (var ball : drop.getBallsList()) {
            verifyBall(drop.getBoard(), bet, ball.getBucket(), ball.getRightStepsList(), ball.getPayoutMinor());
            total = Math.addExact(total, ball.getPayoutMinor());
        }
        if (drop.getPayoutMinor() != total) {
            throw new IllegalStateException("Plinko round has an incorrect payout");
        }
    }

    private static void verifyBall(Board board, long bet, int bucket, List<Boolean> steps, long payout) {
        if (steps.size() != board.getRows() || bucket != steps.stream().filter(Boolean::booleanValue).count()
                || bucket >= board.getMultipliersHundredthsCount()) {
            throw new IllegalStateException("Plinko path does not reach its bucket");
        }
        long tenths = Math.multiplyExact(bet / 10, Integer.toUnsignedLong(board.getMultipliersHundredths(bucket)));
        if (payout < tenths / 10 || payout > (tenths + 9) / 10) {
            throw new IllegalStateException("Plinko ball has an incorrect payout");
        }
    }

}
