export type AutoBetFields = {
  rounds: string;
  loss: string;
  profit: string;
  onWin: 'reset' | 'increase';
  onLoss: 'reset' | 'increase';
  winIncrease: string;
  lossIncrease: string;
};
export const defaultAutoBetFields: AutoBetFields = {
  rounds: '10',
  loss: '',
  profit: '',
  onWin: 'reset',
  onLoss: 'reset',
  winIncrease: '0',
  lossIncrease: '0',
};
export type AutoBetRun = {
  remaining: number;
  loss: bigint;
  profit: bigint;
  startBalance: bigint;
  betMinor: number;
  baseBetMinor: number;
  winIncrease?: number;
  lossIncrease?: number;
  lastRoundId?: string;
  stopping: boolean;
  status: string;
};
export function readAutoBetSettings(fields: AutoBetFields) {
  const remaining = Number(fields.rounds);
  if (!Number.isInteger(remaining) || remaining < 1 || remaining > 100) return;
  for (const limit of [fields.loss, fields.profit]) {
    if (
      limit !== '' &&
      (!/^\d+(?:\.\d{1,2})?$/.test(limit) || Number(limit) < 0 || Number(limit) > 1_000_000)
    )
      return;
  }
  for (const [mode, percent] of [
    [fields.onWin, fields.winIncrease],
    [fields.onLoss, fields.lossIncrease],
  ]) {
    if (mode !== 'reset' && mode !== 'increase') return;
    if (mode === 'increase' && (!/^\d+(?:\.\d{1,2})?$/.test(percent) || Number(percent) > 1000))
      return;
  }
  return {
    remaining,
    loss: BigInt(Math.round(Number(fields.loss) * 100)),
    profit: BigInt(Math.round(Number(fields.profit) * 100)),
    winIncrease:
      fields.onWin === 'increase' ? Math.round(Number(fields.winIncrease) * 100) : undefined,
    lossIncrease:
      fields.onLoss === 'increase' ? Math.round(Number(fields.lossIncrease) * 100) : undefined,
  };
}
export function settleAutoBet<Run extends AutoBetRun>(
  run: Run,
  roundId: string,
  balance: bigint,
  won: boolean,
) {
  if (!run.remaining || run.lastRoundId === roundId) return run;
  const remaining = run.remaining - 1;
  const change = balance - run.startBalance;
  const status = run.stopping
    ? 'Auto Bet stopped.'
    : run.loss > 0n && change <= -run.loss
      ? 'Stop on loss reached.'
      : run.profit > 0n && change >= run.profit
        ? 'Stop on profit reached.'
        : remaining === 0
          ? 'Auto Bet complete.'
          : '';
  const increase = won ? run.winIncrease : run.lossIncrease;
  const betMinor =
    increase === undefined
      ? run.baseBetMinor
      : Number(((BigInt(run.betMinor) * (10_000n + BigInt(increase)) + 99_999n) / 100_000n) * 10n);
  return { ...run, betMinor, lastRoundId: roundId, remaining: status ? 0 : remaining, status };
}
