import { describe, expect, it } from 'vitest';
import { gameFromSearch, wheelSectors } from './data';
import { expectedReturn, hiloPayout, minesOutcomes, plinkoOutcomes, spireOutcomes } from './math';

describe('public math models', () => {
  it('prices Plinko pockets from the symmetric binomial distribution', () => {
    const pockets = plinkoOutcomes(12, 1);
    expect(pockets).toHaveLength(13);
    expect(pockets[0]).toEqual({ probability: 1 / 4096, payout: 25.04 });
    expect(pockets[6]).toEqual({ probability: 924 / 4096, payout: 0.25 });
    expect(pockets).toEqual([...pockets].reverse());
    expect(pockets.reduce((sum, pocket) => sum + pocket.probability, 0)).toBe(1);
    expect(expectedReturn(pockets)).toBeCloseTo(0.96, 3);
  });

  it('includes engine rounding in fixed-target payouts', () => {
    const firstMinesPick = minesOutcomes(3)[0];
    expect(firstMinesPick).toEqual({ probability: 22 / 25, payout: 1.09 });
    expect(minesOutcomes(24)).toEqual([{ probability: 1 / 25, payout: 24 }]);
    expect(spireOutcomes(2).at(-1)).toEqual({ probability: 1 / 256, payout: 245.76 });
    expect(hiloPayout(6)).toBe(214);
    expect(hiloPayout(0)).toBe(0);
  });

  it('derives 96% gross return from the Wheel preview sectors', () => {
    expect(wheelSectors).toHaveLength(25);
    expect(wheelSectors.reduce((sum, payout) => sum + payout, 0)).toBe(24);
  });

  it('resolves direct game URLs and falls back to Plinko for unknown IDs', () => {
    expect(gameFromSearch('?game=wheel')).toBe('wheel');
    expect(gameFromSearch('?game=constructor')).toBe('plinko');
    expect(gameFromSearch('')).toBe('plinko');
  });
});
