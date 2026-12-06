import { equals } from '@bufbuild/protobuf';
import { PaytableSchema, type Outcome, type Paytable } from '@wagerweave/contracts/wheel';
export { constellationFor } from './constellations';

const sectorCount = 25;

export function parseBetAmount(text: string): bigint | undefined {
  const amount = text.trim();
  if (!/^(?:\d+(?:[.,]\d{0,2})?|[.,]\d{1,2})$/.test(amount)) return;
  const [whole, cents = ''] = amount.split(/[.,]/);
  return BigInt(whole || '0') * 100n + BigInt(cents.padEnd(2, '0'));
}

export function validPaytable(paytable: Paytable | undefined): paytable is Paytable {
  if (!paytable || (paytable.multipliers.length && paytable.multipliersHundredths.length))
    return false;
  const multipliers = payoutMultipliers(paytable);
  return (
    multipliers.length === sectorCount &&
    multipliers.every(
      (multiplier) => Number.isInteger(multiplier) && multiplier >= 0 && multiplier <= 1000,
    ) &&
    multipliers.reduce((total, multiplier) => total + multiplier, 0) === 2400 &&
    paytable.stakesMinor.length > 0 &&
    paytable.stakesMinor.every(
      (stake) =>
        stake > 0n && multipliers.every((factor) => (stake * BigInt(factor)) % 100n === 0n),
    ) &&
    paytable.mathFingerprint.length === 64
  );
}

export function payoutMultipliers(paytable: Paytable) {
  return paytable.multipliersHundredths.length
    ? paytable.multipliersHundredths
    : paytable.multipliers.map((multiplier) => multiplier * 100);
}

export function formatMultiplier(hundredths: number) {
  return `${hundredths / 100}×`;
}

export function validOutcome(
  outcome: Outcome | undefined,
  paytable: Paytable,
  stake: bigint,
): outcome is Outcome {
  if (!outcome?.roundId || !outcome.paytable) return false;
  const multiplier = payoutMultipliers(paytable)[outcome.sectorIndex];
  if (multiplier === undefined) return false;
  const numerator = BigInt(multiplier) * stake;
  return (
    paytable.stakesMinor.includes(stake) &&
    outcome.betMinor === stake &&
    equals(PaytableSchema, paytable, outcome.paytable) &&
    numerator % 100n === 0n &&
    outcome.payoutMinor === numerator / 100n
  );
}

function sectorAngle(sector: number, count: number) {
  return (sector * 360) / count;
}

export function restingRotation(sector: number, count: number) {
  return -sectorAngle(sector, count);
}

export function nextRotation(current: number, sector: number, count: number) {
  const distance = restingRotation(sector, count) - current;
  return current + 4 * 360 + (((distance % 360) + 360) % 360);
}

export function payoutGroups(multipliers: readonly number[]) {
  const counts = new Map<number, number>();
  for (const multiplier of multipliers) {
    counts.set(multiplier, (counts.get(multiplier) ?? 0) + 1);
  }
  return [...counts].sort(([a], [b]) => b - a);
}
