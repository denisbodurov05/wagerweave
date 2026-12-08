import { RoundStatus, type Round } from '@wagerweave/contracts/rgs';
import type { CompletedRound } from './demo-ledger';
import { slots, type BallCount, type Slot } from './round';

export type OperatorResult = Omit<CompletedRound, 'number'> & { id: string };
export type PlayedRound = CompletedRound | OperatorResult;

export function ballMode(count: number | undefined): BallCount | undefined {
  return count === 1 || count === 2 ? count : undefined;
}

function isSlot(value: number): value is Slot {
  return slots.some((slot) => slot === value);
}

export function operatorResult(round: Round): OperatorResult {
  const { summary, shellPlayback: outcome } = round;
  const count = ballMode(summary?.shellBallCount);
  if (
    summary?.game !== 'shell' ||
    summary.status !== RoundStatus.SETTLED ||
    !outcome ||
    !count ||
    outcome.roundId !== summary.id ||
    outcome.mathFingerprint !== summary.mathFingerprint ||
    outcome.betMinor !== summary.wagerMinor ||
    outcome.payoutMinor !== summary.payoutMinor ||
    !isSlot(outcome.pickedCup) ||
    !outcome.ballCups.every(isSlot) ||
    new Set(outcome.ballCups).size !== count ||
    outcome.ballCups.length !== count
  ) {
    throw new Error('The server could not verify this Shell result.');
  }
  return {
    id: summary.id,
    ballCount: count,
    betMinor: Number(outcome.betMinor),
    picked: outcome.pickedCup,
    balls: outcome.ballCups,
    payoutMinor: Number(outcome.payoutMinor),
  };
}
