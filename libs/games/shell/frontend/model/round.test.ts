import { expect, test } from 'vitest';
import {
  drawBallSlots,
  drawWinningCup,
  fastShuffle,
  planSwaps,
  slotX,
  slots,
  swapFrame,
} from './round';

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

test.each([
  [2, 0.2],
  [3, 0.8],
])('plans %i direct passes between adjacent cups', (count, draw) => {
  const swaps = planSwaps(fastShuffle.swaps, () => draw);
  const directPasses = swaps.filter((swap) => swap.path === 'direct');

  expect(swaps).toHaveLength(fastShuffle.swaps);
  expect(directPasses).toHaveLength(count);
  expect(directPasses.every(({ first, second }) => second - first === 1)).toBe(true);
});

test('direct passes overlap the moving cups and keep the third cup in place', () => {
  const swap = { first: 0, second: 1, direction: 1, path: 'direct' } as const;
  const moving = swapFrame(swap, 0.5);
  const [left, middle, right] = moving.cups;

  expect(left!.x).toBeCloseTo(middle!.x);
  expect(left!.z - middle!.z).toBeGreaterThan(0);
  expect(left!.z - middle!.z).toBeLessThan(0.5);
  expect(right).toMatchObject({ x: slotX(2), z: 0, lift: 0 });
  expect(moving.balls).toEqual([]);
});

test('draws fading trails during swaps and clears them at the destination', () => {
  const swap = { first: 0, second: 2, direction: 1, path: 'arc' } as const;
  const moving = swapFrame(swap, 0.5);

  expect(moving.balls).toEqual([]);
  expect(moving.cups[0]!.z).toBeGreaterThan(1.6);
  expect(moving.trails![0]!.x).toBeLessThan(moving.cups[0]!.x);
  expect(moving.trails![2]!.opacity).toBeLessThan(moving.trails![0]!.opacity);

  const settled = swapFrame(swap, 1);
  expect(settled.cups.map((cup) => cup.x)).toEqual([slotX(2), slotX(1), slotX(0)]);
  expect(settled.trails).toBeUndefined();
});
