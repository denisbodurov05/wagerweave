import { describe, expect, it } from 'vitest';
import { gameFromSearch } from './data';
import profiles from './generated/profiles.json';
import {
  expectedReturn,
  hiloPayout,
  minesOutcomes,
  plinkoOutcomes,
  shellModes,
  shellOutcomes,
  spireOutcomes,
  wheelOutcomes,
} from './math';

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

  it('derives Star Wheel probabilities and RTP from the current engine paytable', () => {
    const outcomes = wheelOutcomes();
    expect(outcomes.map(({ payout, count }) => [payout, count])).toEqual([
      [0, 6],
      [0.2, 5],
      [0.3, 1],
      [0.5, 5],
      [0.7, 1],
      [1, 3],
      [1.5, 1],
      [2, 1],
      [3, 1],
      [10, 1],
    ]);
    expect(outcomes.reduce((total, outcome) => total + outcome.count, 0)).toBe(25);
    expect(outcomes.reduce((total, outcome) => total + outcome.probability, 0)).toBeCloseTo(1);
    expect(expectedReturn(outcomes)).toBeCloseTo(0.96);
    const { multipliersHundredths, stakesMinor } = profiles.wheel;
    expect(
      stakesMinor.every((stake) =>
        multipliersHundredths.every((value) => (stake * value) % 100 === 0),
      ),
    ).toBe(true);
  });

  it('resolves direct game URLs and falls back to Plinko for unknown IDs', () => {
    expect(gameFromSearch('?game=wheel')).toBe('wheel');
    expect(gameFromSearch('?game=shell')).toBe('shell');
    expect(gameFromSearch('?game=constructor')).toBe('plinko');
    expect(gameFromSearch('')).toBe('plinko');
  });

  it('keeps the theoretical return at 96% in both Shell demo modes', () => {
    const oneBall = shellOutcomes(shellModes[0]);
    const twoBalls = shellOutcomes(shellModes[1]);
    expect(oneBall).toEqual([
      { label: 'Miss', probability: 2 / 3, payout: 0 },
      { label: 'Hit', probability: 1 / 3, payout: 2.88 },
    ]);
    expect(twoBalls).toEqual([
      { label: 'Miss', probability: 1 / 3, payout: 0 },
      { label: 'Hit', probability: 2 / 3, payout: 1.44 },
    ]);
    expect(expectedReturn(oneBall)).toBeCloseTo(0.96);
    expect(expectedReturn(twoBalls)).toBeCloseTo(0.96);
  });
});
