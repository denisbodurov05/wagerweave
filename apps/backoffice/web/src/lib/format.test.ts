import { expect, test } from 'vitest';
import { money, parseDollars } from './format';

test('parses whole dollars, fractional dollars and the minimum stake exactly', () => {
  expect(['12', '1.2', '1.29', '0.01'].map(parseDollars)).toEqual([1200, 120, 129, 1]);
});

test('rejects zero, signed values and fractions of a cent', () => {
  expect(() => parseDollars('0.00')).toThrow('The amount must be greater than zero.');
  for (const amount of ['-1.00', '1.005', '1,000.00', '1e2']) {
    expect(() => parseDollars(amount)).toThrow('Enter a USD amount with up to two decimals.');
  }
});

test('formats signed minor units outside the safe integer range without losing cents', () => {
  expect(money(-9007199254740993n, 'USD')).toBe('−USD 90,071,992,547,409.93');
  expect(money(0n, 'USD')).toBe('USD 0.00');
});
