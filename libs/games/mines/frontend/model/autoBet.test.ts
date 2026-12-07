import { settleAutoBet } from '@wagerweave/client-common/reveal/model/autoBet';
import { describe, expect, it } from 'vitest';
import {
  defaultMinesAutoFields,
  readMinesAutoSettings,
  nextMinesTile,
  resizeMinesPath,
  type MinesAutoRun,
} from './autoBet';

describe('Casino Mines Auto Bet', () => {
  it('bounds the target by the remaining safe tiles and validates an ordered unique path', () => {
    const fields = { ...defaultMinesAutoFields, picks: '2', customPath: true, path: [24, 0] };
    const settings = readMinesAutoSettings(fields, 23);
    expect(settings?.path).toEqual([24, 0]);
    expect(settings?.path).not.toBe(fields.path);
    expect(readMinesAutoSettings(fields, 24)).toBeUndefined();
    for (const path of [[1, 1], [-1, 2], [1, 25], [1.5, 2], [0]]) {
      expect(readMinesAutoSettings({ ...fields, path }, 3)).toBeUndefined();
    }
    for (const picks of ['0', '23', '1.5', 'Infinity']) {
      expect(readMinesAutoSettings({ ...defaultMinesAutoFields, picks }, 3)).toBeUndefined();
    }
    expect(readMinesAutoSettings(defaultMinesAutoFields, 24)?.picks).toBe(1);
    expect(readMinesAutoSettings({ ...fields, loss: '0.001' }, 3)).toBeUndefined();
    expect(
      readMinesAutoSettings({ ...fields, winIncrease: '-1', onWin: 'increase' }, 3),
    ).toBeUndefined();
  });

  it('samples only unopened tiles and respects the custom order', () => {
    const picks: number[] = [];
    for (let count = 0; count < 25; count++) {
      const tile = nextMinesTile(picks, undefined, () => (count % 2 ? 0 : 0.999999));
      expect(picks).not.toContain(tile);
      expect(tile).toBeGreaterThanOrEqual(0);
      expect(tile).toBeLessThan(25);
      picks.push(tile);
    }
    expect(new Set(picks).size).toBe(25);
    expect(nextMinesTile([], [24, 0])).toBe(24);
    expect(nextMinesTile([24], [24, 0])).toBe(0);
    expect(resizeMinesPath([24, 0], 3)).toEqual([24, 0, 1]);
    expect(resizeMinesPath([24, 0], 1)).toEqual([24]);
  });

  it('settles once, applies stake progression, and stops at the net limit', () => {
    const run: MinesAutoRun = {
      remaining: 3,
      picks: 2,
      mineCount: 3,
      loss: 300n,
      profit: 100n,
      startBalance: 10000n,
      betMinor: 110,
      baseBetMinor: 100,
      winIncrease: 500,
      stopping: false,
      status: '',
    };
    const next = settleAutoBet(run, 'one', 10050n, true);
    expect(next).toMatchObject({ betMinor: 120, remaining: 2 });
    expect(settleAutoBet(next, 'one', 10050n, true)).toBe(next);
    expect(settleAutoBet(next, 'two', 10100n, true)).toMatchObject({
      remaining: 0,
      status: 'Stop on profit reached.',
    });
    expect(settleAutoBet(run, 'loss', 9700n, false)).toMatchObject({
      remaining: 0,
      status: 'Stop on loss reached.',
      betMinor: 100,
    });
    expect(settleAutoBet({ ...run, stopping: true }, 'stop', 10010n, true).remaining).toBe(0);
  });
});
