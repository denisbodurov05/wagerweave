import shellProfile from '../../../libs/games/shell/math/profile.json';
import profiles from './generated/profiles.json';

export const percent = new Intl.NumberFormat('en', {
  style: 'percent',
  maximumFractionDigits: 2,
});
const smallPercent = new Intl.NumberFormat('en', {
  style: 'percent',
  maximumFractionDigits: 7,
});
const amount = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });

export function probability(value: number) {
  return (value > 0 && value < 0.0001 ? smallPercent : percent).format(value);
}

export function multiple(value: number) {
  return amount.format(value) + '×';
}

export function choose(n: number, k: number) {
  let result = 1;
  for (let i = 1; i <= k; i += 1) {
    result = (result * (n - k + i)) / i;
  }
  return result;
}

export function plinkoOutcomes(rows: number, risk: number) {
  return profiles.plinko.multipliersHundredths[rows - profiles.plinko.minRows][risk].map(
    (payout, pocket) => ({ probability: choose(rows, pocket) / 2 ** rows, payout: payout / 100 }),
  );
}

export function minesOutcomes(mines: number) {
  const { tiles, payoutsMinor } = profiles.mines;
  return payoutsMinor[mines - 1].map((payout, index) => {
    const picks = index + 1;
    return {
      probability: choose(tiles - mines, picks) / choose(tiles, picks),
      payout: payout / profiles.exampleStakeMinor,
    };
  });
}

export function spireOutcomes(risk: number) {
  const { safe, columns, payoutsMinor } = profiles.spire.layouts[risk];
  return payoutsMinor.map((payout, index) => ({
    probability: (safe / columns) ** (index + 1),
    payout: payout / profiles.exampleStakeMinor,
  }));
}

export function wheelOutcomes() {
  const { multipliersHundredths: sectors } = profiles.wheel;
  const counts = new Map<number, number>();
  for (const multiplier of sectors) {
    counts.set(multiplier, (counts.get(multiplier) ?? 0) + 1);
  }
  return [...counts]
    .sort(([first], [second]) => first - second)
    .map(([multiplier, count]) => ({
      payout: multiplier / 100,
      count,
      probability: count / sectors.length,
    }));
}

export const shellCupCount = shellProfile.cupCount;
export const shellModes = [
  { balls: 1, label: '1 ball', multiplierHundredths: shellProfile.hitMultipliersHundredths[0] },
  { balls: 2, label: '2 balls', multiplierHundredths: shellProfile.hitMultipliersHundredths[1] },
] as const;

export function shellOutcomes({ balls, multiplierHundredths }: (typeof shellModes)[number]) {
  return [
    { label: 'Miss', probability: (shellCupCount - balls) / shellCupCount, payout: 0 },
    { label: 'Hit', probability: balls / shellCupCount, payout: multiplierHundredths / 100 },
  ] as const;
}

export function expectedReturn(outcomes: readonly { probability: number; payout: number }[]) {
  return outcomes.reduce((total, outcome) => total + outcome.probability * outcome.payout, 0);
}

export function hiloPayout(winningRanks: number, valueMinor = profiles.exampleStakeMinor) {
  return winningRanks > 0 ? Math.floor((valueMinor * 1287) / (100 * winningRanks)) : 0;
}
