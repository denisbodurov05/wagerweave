import { create } from '@bufbuild/protobuf';
import {
  BoardSchema,
  DropResponseSchema,
  PaytableSchema,
  Risk,
} from '@wagerweave/contracts/plinko';
import { expect, test } from 'vitest';
import { readAutoSettings, stopAt, validDrop, type AutoRun, type Selection } from './rounds';

const multipliers = [500, 300, 150, 100, 55, 100, 150, 300, 500];
const lowMultipliers = [300, 200, 150, 100, 75, 100, 150, 200, 300];
const board = create(BoardSchema, {
  rows: 8,
  risk: Risk.HIGH,
  mathVersion: 'pinned-release',
  mathFingerprint: 'release-fingerprint',
  multipliersHundredths: multipliers,
});
const release = create(BoardSchema, {
  ...board,
  risk: Risk.LOW,
  multipliersHundredths: lowMultipliers,
  paytables: [
    create(PaytableSchema, {
      rows: 8,
      risk: Risk.LOW,
      multipliersHundredths: lowMultipliers,
    }),
    create(PaytableSchema, { rows: 8, risk: Risk.HIGH, multipliersHundredths: multipliers }),
  ],
});
const selection: Selection = { rows: 8, risk: Risk.HIGH, balls: 2 };
const path = [true, false, true, false, true, false, true, false];
const ball = { bucket: 4, rightSteps: path, payoutMinor: 60n };
const drop = create(DropResponseSchema, {
  board,
  betMinor: 110n,
  payoutMinor: 121n,
  balls: [ball, { ...ball, payoutMinor: 61n }],
});

test('accepts a pinned batch with floor and ceiling payouts for the same multiplier', () => {
  expect(validDrop(drop, release, 110n, selection)).toBe(true);
});

test('accepts a legacy single-ball result stored at the top level', () => {
  const single = create(DropResponseSchema, { board, betMinor: 100n, ...ball, payoutMinor: 55n });

  expect(validDrop(single, board, 100n)).toBe(true);
});

test.each([
  {
    issue: 'math fingerprint',
    reply: { ...drop, board: { ...board, mathFingerprint: 'another' } },
  },
  { issue: 'risk', reply: { ...drop, board: { ...board, risk: Risk.LOW } } },
  { issue: 'stake', reply: { ...drop, betMinor: 100n } },
  { issue: 'ball count', reply: { ...drop, balls: drop.balls.slice(0, 1), payoutMinor: 60n } },
  {
    issue: 'bucket',
    reply: {
      ...drop,
      balls: [{ ...drop.balls[0], bucket: 5, payoutMinor: 110n }, drop.balls[1]],
      payoutMinor: 171n,
    },
  },
  {
    issue: 'ball payout',
    reply: {
      ...drop,
      balls: [{ ...drop.balls[0], payoutMinor: 62n }, drop.balls[1]],
      payoutMinor: 123n,
    },
  },
  { issue: 'batch payout', reply: { ...drop, payoutMinor: 122n } },
])('rejects a drop with the wrong $issue', ({ reply }) => {
  expect(validDrop(reply, release, 110n, selection)).toBe(false);
});

test('reads Auto Bet limits as integer cents and allows an omitted limit', () => {
  expect(readAutoSettings({ rounds: '10', loss: '1.23', profit: '' })).toEqual({
    remaining: 10,
    loss: 123n,
    profit: 0n,
  });
});

test.each([
  { rounds: '101', loss: '', profit: '' },
  { rounds: '1.5', loss: '', profit: '' },
  { rounds: '5', loss: '0', profit: '' },
  { rounds: '5', loss: '', profit: '1.005' },
])('rejects invalid Auto Bet settings %o', (fields) => {
  expect(readAutoSettings(fields)).toBeUndefined();
});

const run: AutoRun = { remaining: 5, startBalance: 1_000n, loss: 100n, profit: 200n };

test.each([
  { balance: 900n, message: 'Stop on loss reached.' },
  { balance: 1_200n, message: 'Stop on profit reached.' },
  { balance: 901n, message: undefined },
  { balance: 1_199n, message: undefined },
])('checks Auto Bet limits at a balance of $balance cents', ({ balance, message }) => {
  expect(stopAt(run, balance)).toBe(message);
});

test('stops Auto Bet after the last requested round', () => {
  expect(stopAt({ ...run, remaining: 1 }, 1_000n)).toBe('Auto Bet complete.');
});
