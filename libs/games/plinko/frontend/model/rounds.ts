import type { Board, DropOptions, DropResponse } from '@wagerweave/contracts/plinko';
import { dollars } from '@wagerweave/frontend-runtime/sandbox';

export type Selection = Pick<DropOptions, 'rows' | 'risk' | 'balls'>;
export type Flight = { outcome: DropResponse; balance: bigint; wager: bigint };
export type AutoFields = { rounds: string; loss: string; profit: string };
export type AutoRun = {
  remaining: number;
  startBalance: bigint;
  loss: bigint;
  profit: bigint;
  status?: string;
};

export type DemoRound = {
  id: string;
  date: Date;
  wagerMinor: bigint;
  payoutMinor: bigint;
  options?: Selection;
};

export function readAutoSettings(fields: AutoFields) {
  const remaining = Number(fields.rounds);
  if (!Number.isInteger(remaining) || remaining < 1 || remaining > 100) return;
  for (const limit of [fields.loss, fields.profit]) {
    if (
      limit !== '' &&
      (!/^(?:\d+|\d*\.\d{1,2})$/.test(limit) || Number(limit) < 0.01 || Number(limit) > 1_000_000)
    ) {
      return;
    }
  }
  return {
    remaining,
    loss: BigInt(Math.round(Number(fields.loss) * 100)),
    profit: BigInt(Math.round(Number(fields.profit) * 100)),
  };
}

export function display(amount: bigint) {
  return `$${dollars(amount).toFixed(2)}`;
}

export function validBoard(board: Pick<Board, 'rows' | 'multipliersHundredths'>) {
  return (
    board.rows >= 1 && board.rows <= 32 && board.multipliersHundredths.length === board.rows + 1
  );
}

export function paytable(board: Board, selection?: Selection) {
  if (!selection) return board;
  return board.paytables.find(
    (table) => table.rows === selection.rows && table.risk === selection.risk,
  );
}

export function validDrop(
  outcome: DropResponse,
  release: Board,
  bet: bigint,
  selection?: Selection,
) {
  const table = paytable(release, selection);
  const board = outcome.board;
  if (
    !table ||
    !validBoard(table) ||
    !board ||
    board.rows !== table.rows ||
    board.risk !== table.risk ||
    board.mathFingerprint !== release.mathFingerprint ||
    board.mathVersion !== release.mathVersion ||
    outcome.betMinor !== bet ||
    board.multipliersHundredths.length !== table.multipliersHundredths.length ||
    board.multipliersHundredths.some(
      (multiplier, index) => multiplier !== table.multipliersHundredths[index],
    ) ||
    outcome.balls.length !== (selection?.balls ?? 0)
  )
    return false;
  let total = 0n;
  for (const ball of outcome.balls.length ? outcome.balls : [outcome]) {
    const bucket = ball.rightSteps.filter(Boolean).length;
    if (ball.rightSteps.length !== board.rows || ball.bucket !== bucket) return false;
    const tenths = (bet / 10n) * BigInt(table.multipliersHundredths[bucket]);
    if (ball.payoutMinor < tenths / 10n || ball.payoutMinor > (tenths + 9n) / 10n) return false;
    total += ball.payoutMinor;
  }
  return total === outcome.payoutMinor;
}

export function stopAt(run: AutoRun, balance: bigint): string | undefined {
  const change = balance - run.startBalance;
  if (run.loss > 0n && change <= -run.loss) return 'Stop on loss reached.';
  if (run.profit > 0n && change >= run.profit) return 'Stop on profit reached.';
  if (run.remaining === 1) return 'Auto Bet complete.';
}
