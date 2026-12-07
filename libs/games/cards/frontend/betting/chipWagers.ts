export function chipWagers(
  stakes: readonly number[],
  balance: bigint,
): ReadonlyMap<number, number> {
  const affordable = stakes.filter((stake) => stake <= balance);
  const targets = new Map(affordable.map((stake) => [stake, stake]));

  // Work back from an offer's stakes so every chip can lead to an approved wager.
  for (let total = Math.max(0, ...affordable); total > 0; total--) {
    const target = targets.get(total);
    if (target === undefined) continue;
    for (const chip of affordable) {
      const smaller = total - chip;
      if (smaller >= 0 && target < (targets.get(smaller) ?? Infinity)) {
        targets.set(smaller, target);
      }
    }
  }
  return targets;
}

export function chipStack(total: number, stakes: readonly number[]): number[] {
  if (total === 0) return [];
  if (stakes.includes(total)) return [total];

  const denominations = stakes.filter((stake) => stake <= total).sort((a, b) => b - a);
  // Keep the fewest chips that represent each value exactly.
  const counts = Array<number>(total + 1).fill(Infinity);
  const choices = Array<number>(total + 1).fill(0);
  counts[0] = 0;
  for (let amount = 1; amount <= total; amount++) {
    for (const chip of denominations) {
      const count = (counts[amount - chip] ?? Infinity) + 1;
      if (count < counts[amount]!) {
        counts[amount] = count;
        choices[amount] = chip;
      }
    }
  }
  if (!choices[total]) return [];

  const stack: number[] = [];
  for (let remaining = total; remaining > 0;) {
    const chip = choices[remaining]!;
    stack.push(chip);
    remaining -= chip;
  }
  return stack.reverse();
}
