import { expect, test } from 'vitest';
import { queryValue, scopedHref } from './query';

test('preserves the operator, game and exact player reference in record links', () => {
  const link = scopedHref('/rounds', {
    operator: 'operator-a',
    game: 'shell',
    playerReference: 'test+player #2',
  });
  const result = new URL(link, 'http://localhost');
  expect(result.pathname).toBe('/rounds');
  expect(Object.fromEntries(result.searchParams)).toEqual({
    operator: 'operator-a',
    game: 'shell',
    playerReference: 'test+player #2',
  });
  expect(scopedHref('/rounds', { playerReference: '' })).toBe('/rounds');
  expect(queryValue({ operator: ['one', 'two'] }, 'operator')).toBe('');
});
