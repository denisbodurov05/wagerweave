import { Status, type Snapshot } from '@wagerweave/contracts/mines';
import { RoundPayouts } from '@wagerweave/client-common/reveal/components/RoundReadouts';

export function SpirePayouts({
  round,
  stake,
  columns,
  safe,
  animateLoss,
  confirmedCashout,
}: {
  round?: Snapshot;
  stake: bigint | undefined;
  columns: number;
  safe: number;
  animateLoss: boolean;
  confirmedCashout: boolean;
}) {
  const active = round?.status === Status.ACTIVE;
  const current = round?.payoutMinor ?? 0n;
  const currentMultiplier =
    current > 0n ? 0.96 * (columns / safe) ** (round?.picks.length ?? 0) : 0;
  const finished = round?.status === Status.CASHED_OUT && round.picks.length === 8;
  const next = finished
    ? undefined
    : active
      ? round.nextPayoutMinor
      : stake === undefined
        ? undefined
        : (stake * 96n * BigInt(columns)) / (100n * BigInt(safe));
  const nextMultiplier = 0.96 * (columns / safe) ** (active ? round.picks.length + 1 : 1);

  return (
    <RoundPayouts
      round={round}
      next={next}
      currentMultiplier={currentMultiplier}
      nextMultiplier={nextMultiplier}
      animateLoss={animateLoss}
      confirmedCashout={confirmedCashout}
      summit={finished}
      label="Climb payouts"
    />
  );
}
