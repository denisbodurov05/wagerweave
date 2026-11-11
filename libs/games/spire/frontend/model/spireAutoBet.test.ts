import { describe, expect, it } from 'vitest';
import {
  defaultSpireAutoFields,
  readSpireAutoSettings,
  settleSpireAuto,
  type SpireAutoRun,
} from './spireAutoBet';

const fields = { ...defaultSpireAutoFields, rounds: '3', floor: '2' };
const run: SpireAutoRun = {
  remaining: 3,
  floor: 2,
  loss: 100n,
  profit: 200n,
  startBalance: 10_000n,
  betMinor: 100,
  baseBetMinor: 100,
  columns: 3,
  stopping: false,
  status: '',
};

describe('Moon Spire Auto Bet', () => {
  it('accepts bounded climbs, floors and exact minor-unit limits', () => {
    expect(readSpireAutoSettings({ ...fields, loss: '1.25', profit: '2.10' })).toMatchObject({
      remaining: 3,
      floor: 2,
      loss: 125n,
      profit: 210n,
    });
    expect(readSpireAutoSettings(fields)?.loss).toBe(0n);
    for (const invalid of [
      { rounds: '0' },
      { rounds: '101' },
      { rounds: '1.5' },
      { floor: '0' },
      { floor: '9' },
      { floor: '1.5' },
      { loss: '-1' },
      { loss: '0.001' },
      { profit: 'Infinity' },
      { profit: '1000001' },
    ]) {
      expect(readSpireAutoSettings({ ...fields, ...invalid })).toBeUndefined();
    }
  });

  it('counts each settled round once, including after repeated renders', () => {
    const first = settleSpireAuto(run, 'round-1', 10_050n, true);
    expect(first.remaining).toBe(2);
    expect(settleSpireAuto(first, 'round-1', 10_050n, true)).toBe(first);
    const second = settleSpireAuto(first, 'round-2', 10_100n, true);
    const final = settleSpireAuto(second, 'round-3', 10_150n, true);
    expect(final.remaining).toBe(0);
    expect(final.status).toBe('Auto Bet complete.');
    expect(settleSpireAuto(final, 'round-4', 10_200n, true)).toBe(final);
  });

  it('stops at the inclusive net loss or profit limit', () => {
    expect(settleSpireAuto(run, 'loss', 9_900n, false)).toMatchObject({
      remaining: 0,
      status: 'Stop on loss reached.',
    });
    expect(settleSpireAuto(run, 'profit', 10_200n, true)).toMatchObject({
      remaining: 0,
      status: 'Stop on profit reached.',
    });
    expect(settleSpireAuto(run, 'under-limit', 9_901n, false).remaining).toBe(2);
  });

  it('finishes the current climb without scheduling another when stopped', () => {
    expect(settleSpireAuto({ ...run, stopping: true }, 'stopped', 10_050n, true)).toMatchObject({
      remaining: 0,
      status: 'Auto Bet stopped.',
    });
  });

  it('validates percentages and freezes a path containing only playable columns', () => {
    const custom = {
      ...fields,
      customPath: true,
      path: [2, 1, 0, 0, 0, 0, 0, 0],
      onWin: 'increase' as const,
      winIncrease: '12.50',
    };
    const settings = readSpireAutoSettings(custom, 3);
    expect(settings?.winIncrease).toBe(1250);
    expect(settings?.path).toEqual([2, 1]);
    expect(settings?.path).not.toBe(custom.path);
    expect(readSpireAutoSettings(custom, 2)).toBeUndefined();
    expect(readSpireAutoSettings({ ...custom, path: [0] }, 3)).toBeUndefined();
    expect(readSpireAutoSettings({ ...custom, winIncrease: '1000.01' }, 3)).toBeUndefined();
    expect(readSpireAutoSettings({ ...custom, winIncrease: '1.001' }, 3)).toBeUndefined();
    expect(readSpireAutoSettings({ ...custom, winIncrease: '-1' }, 3)).toBeUndefined();
    expect(readSpireAutoSettings({ ...fields, loss: '0.00' })?.loss).toBe(0n);
  });

  it('compounds losses, resets wins to the original stake, and rounds increases up to ten cents', () => {
    const increasing = { ...run, remaining: 10, loss: 0n, profit: 0n, lossIncrease: 10_000 };
    const first = settleSpireAuto(increasing, 'loss-1', 9900n, false);
    expect(first.betMinor).toBe(200);
    const second = settleSpireAuto(first, 'loss-2', 9700n, false);
    expect(second.betMinor).toBe(400);
    expect(settleSpireAuto(second, 'win', 10_000n, true).betMinor).toBe(100);
    expect(
      settleSpireAuto({ ...increasing, betMinor: 110, winIncrease: 500 }, 'fraction', 10_000n, true)
        .betMinor,
    ).toBe(120);
    expect(
      settleSpireAuto({ ...increasing, betMinor: 200, winIncrease: 0 }, 'hold', 10_000n, true)
        .betMinor,
    ).toBe(200);
    expect(
      settleSpireAuto({ ...increasing, betMinor: 1000 }, 'over-limit', 9000n, false).betMinor,
    ).toBe(2000);
  });
});
