import { describe, expect, it } from 'vitest';
import { chipStack, chipWagers } from './chipWagers';

describe('Card game chip placement', () => {
  const stakes = [20, 50, 100, 200, 500, 1000];

  it('trades up to the single chip for each complete denomination', () => {
    for (const stake of stakes) {
      expect(chipStack(stake, stakes)).toEqual([stake]);
    }
  });

  it('keeps the full value of mixed or uneven stacks', () => {
    expect(chipStack(60, stakes)).toEqual([20, 20, 20]);
    expect(chipStack(90, stakes)).toEqual([20, 20, 50]);
    expect(chipStack(150, stakes)).toEqual([50, 100]);
    expect(chipStack(600, stakes)).toEqual([100, 500]);
  });

  it('consolidates with the denominations from the current offer', () => {
    expect(chipStack(120, [20, 200, 50])).toEqual([20, 50, 50]);
    expect(chipStack(400, [20, 200, 50])).toEqual([200, 200]);
    expect(chipStack(0, stakes)).toEqual([]);
  });

  it('finds the smallest approved wager reachable from the stacked chips', () => {
    const targets = chipWagers([20, 50, 100, 200], 200n);
    expect(targets.get(40)).toBe(100);
    expect(targets.get(70)).toBe(200);
    expect(targets.get(100)).toBe(100);
    expect(targets.has(180)).toBe(true);
    expect(targets.has(210)).toBe(false);
  });

  it('respects sandbox offer denominations and the available balance', () => {
    const targets = chipWagers([50, 200], 199n);
    expect(targets.get(0)).toBe(50);
    expect(targets.has(100)).toBe(false);
    expect(chipWagers([50, 200], 20n).size).toBe(0);
  });

  it('lets each allowed stake deal and guides larger partial totals to the next allowed bet', () => {
    const targets = chipWagers(stakes, 1000n);
    for (const stake of stakes) {
      expect(targets.get(stake)).toBe(stake);
    }
    expect(targets.get(550)).toBe(1000);
  });
});
