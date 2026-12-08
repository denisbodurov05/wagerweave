import { dollars } from '@wagerweave/client-common/sandbox';
import profile from '@wagerweave/shell-math/profile';
import { slots } from './round';
import type { BallCount, Slot } from './round';

export const betAmounts: readonly number[] = profile.stakesMinor;
export const payoutMultipliers = {
  1: profile.hitMultipliersHundredths[0],
  2: profile.hitMultipliersHundredths[1],
};
export const startingBalanceMinor = 10_000;
const historyLimit = 20;
const storageKey = 'wagerweave.shell.demo.v1';
const legacyStorageKey = 'wagerweave.cup-shuffle.demo.v1';

export type Round = {
  betMinor: number;
  ballCount: BallCount;
  balls: readonly Slot[];
};

export type CompletedRound = Round & {
  number: number;
  picked: Slot;
  payoutMinor: number;
};

export type DemoLedger = { balanceMinor: number; history: CompletedRound[] };

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export function money(minor: number | bigint) {
  return currency.format(typeof minor === 'bigint' ? dollars(minor) : minor / 100);
}

export function winningPayout(betMinor: number, count: BallCount) {
  return (betMinor * payoutMultipliers[count]) / 100;
}

function payoutFor(round: Round, picked: Slot) {
  return round.balls.includes(picked) ? winningPayout(round.betMinor, round.ballCount) : 0;
}

export function settleRound(ledger: DemoLedger, round: Round, picked: Slot): DemoLedger {
  const payoutMinor = payoutFor(round, picked);
  const number = (ledger.history[0]?.number ?? 0) + 1;
  return {
    balanceMinor: ledger.balanceMinor - round.betMinor + payoutMinor,
    history: [{ ...round, number, picked, payoutMinor }, ...ledger.history].slice(0, historyLimit),
  };
}

function isStoredRound(value: unknown): value is CompletedRound {
  if (!value || typeof value !== 'object') return false;
  const { number, betMinor, ballCount, balls, picked, payoutMinor } =
    value as Partial<CompletedRound>;
  return (
    typeof number === 'number' &&
    Number.isSafeInteger(number) &&
    number > 0 &&
    typeof betMinor === 'number' &&
    betAmounts.some((amount) => amount === betMinor) &&
    (ballCount === 1 || ballCount === 2) &&
    Array.isArray(balls) &&
    balls.length === ballCount &&
    balls.every((ball) => slots.includes(ball)) &&
    new Set(balls).size === ballCount &&
    picked !== undefined &&
    slots.includes(picked) &&
    payoutMinor === payoutFor({ betMinor, ballCount, balls }, picked)
  );
}

export function loadLedger(): DemoLedger {
  try {
    const stored = sessionStorage.getItem(storageKey) ?? sessionStorage.getItem(legacyStorageKey);
    const ledger: Partial<DemoLedger> | null = stored ? JSON.parse(stored) : null;
    if (
      typeof ledger?.balanceMinor === 'number' &&
      Number.isSafeInteger(ledger.balanceMinor) &&
      ledger.balanceMinor >= 0 &&
      Array.isArray(ledger.history) &&
      ledger.history.every(isStoredRound)
    ) {
      return { balanceMinor: ledger.balanceMinor, history: ledger.history.slice(0, historyLimit) };
    }
  } catch {
    // The game can run with storage disabled or invalid demo data.
  }
  return { balanceMinor: startingBalanceMinor, history: [] };
}

export function saveLedger(ledger: DemoLedger) {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(ledger));
  } catch {
    // Keep playing with the current page's ledger when storage is disabled.
  }
}
