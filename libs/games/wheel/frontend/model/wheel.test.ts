import { create } from '@bufbuild/protobuf';
import { OutcomeSchema, PaytableSchema } from '@wagerweave/contracts/wheel';
import { expect, test } from 'vitest';
import {
  formatMultiplier,
  nextRotation,
  parseBetAmount,
  payoutMultipliers,
  validOutcome,
} from './wheel';

test('typed bets convert to cents without rounding or depending on the decimal separator', () => {
  expect(parseBetAmount('2')).toBe(200n);
  expect(parseBetAmount('0.20')).toBe(20n);
  expect(parseBetAmount('.5')).toBe(50n);
  expect(parseBetAmount(' 5,00 ')).toBe(500n);
  expect(parseBetAmount('1.')).toBe(100n);

  for (const invalid of ['', '.', '1.001', '2e0', '-0.50', '1,000.00']) {
    expect(parseBetAmount(invalid)).toBeUndefined();
  }
});

test('the replay turns clockwise and stops with the recorded sector under the pointer', () => {
  const count = 25;
  let current = 0;
  for (let sector = 0; sector < count; sector += 1) {
    const next = nextRotation(current, sector, count);
    expect(next - current).toBeGreaterThanOrEqual(4 * 360);
    expect(next - current).toBeLessThan(5 * 360);
    const revolutions = (next + (sector * 360) / count) / 360;
    expect(revolutions).toBeCloseTo(Math.round(revolutions), 10);
    current = next;
  }
});

test('playback must match the pinned paytable and the amount paid by the selected sector', () => {
  const paytable = create(PaytableSchema, {
    multipliers: [0, 3, 10],
    stakesMinor: [100n],
    mathFingerprint: 'a'.repeat(64),
  });
  const settled = {
    roundId: 'round',
    sectorIndex: 1,
    betMinor: 100n,
    payoutMinor: 300n,
    paytable,
  };
  expect(validOutcome(create(OutcomeSchema, settled), paytable, 100n)).toBe(true);
  expect(validOutcome(create(OutcomeSchema, { ...settled, sectorIndex: 2 }), paytable, 100n)).toBe(
    false,
  );
  const otherRelease = create(PaytableSchema, { ...paytable, mathFingerprint: 'b'.repeat(64) });
  expect(validOutcome(create(OutcomeSchema, settled), otherRelease, 100n)).toBe(false);
  expect(payoutMultipliers(paytable)).toEqual([0, 300, 1000]);
});

test('Star Wheel fractional playback verifies the payout to the cent', () => {
  const paytable = create(PaytableSchema, {
    multipliersHundredths: [20, 50, 150],
    stakesMinor: [20n],
  });
  const outcome = create(OutcomeSchema, {
    roundId: 'star-wheel-round',
    sectorIndex: 0,
    betMinor: 20n,
    payoutMinor: 4n,
    paytable,
  });
  expect(validOutcome(outcome, paytable, 20n)).toBe(true);
  expect(validOutcome(create(OutcomeSchema, { ...outcome, payoutMinor: 5n }), paytable, 20n)).toBe(
    false,
  );
  expect(formatMultiplier(payoutMultipliers(paytable)[0])).toBe('0.2×');
});
