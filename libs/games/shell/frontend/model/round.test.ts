import { expect, test } from 'vitest';
import { drawBallSlots, drawWinningCup, planSwaps, slotX, slots, swapFrame } from './round';

test('gives each cup the same number of possible random draws', () => {
  const counts = [0, 0, 0];
  for (let byte = 0; byte < 255; byte += 1) {
    counts[drawWinningCup(() => byte)]! += 1;
  }
  expect(counts).toEqual([85, 85, 85]);

  const bytes = [255, 2];
  expect(drawWinningCup(() => bytes.shift()!)).toBe(2);
  expect(bytes).toHaveLength(0);
});

test('places two balls under distinct cups with equal coverage', () => {
  const layouts = slots.map((slot) => drawBallSlots(2, () => slot));
  expect(layouts).toEqual([
    [1, 2],
    [0, 2],
    [0, 1],
  ]);
  expect(slots.map((slot) => layouts.filter((balls) => balls.includes(slot)).length)).toEqual([
    2, 2, 2,
  ]);
});

test('plans visible swaps from a separate random source', () => {
  const values = [0.8, 0.3, 0.01, 0.7, 0.4, 0.4];
  expect(planSwaps(3, () => values.shift()!)).toEqual([
    { first: 0, second: 2, direction: 1 },
    { first: 0, second: 1, direction: -1 },
    { first: 1, second: 2, direction: 1 },
  ]);
});

test('draws fading trails during swaps and clears them at the destination', () => {
  const swap = { first: 0, second: 2, direction: 1 } as const;
  const moving = swapFrame(swap, 0.5);

  expect(moving.balls).toEqual([]);
  expect(moving.cups[0]!.z).toBeGreaterThan(1.6);
  expect(moving.trails![0]!.x).toBeLessThan(moving.cups[0]!.x);
  expect(moving.trails![2]!.opacity).toBeLessThan(moving.trails![0]!.opacity);

  const settled = swapFrame(swap, 1);
  expect(settled.cups.map((cup) => cup.x)).toEqual([slotX(2), slotX(1), slotX(0)]);
  expect(settled.trails).toBeUndefined();
});
