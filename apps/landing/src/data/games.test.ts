import { expect, test } from 'vitest';
import { demoHref, gameHref, games, slots } from './games';

test('gives each slot skin its own catalogue page and demo link', () => {
  expect(slots.map(gameHref)).toEqual([
    '/games/blossom-bounty',
    '/games/tropical-treats',
    '/games/harvest-haven',
    '/games/frosted-feast',
  ]);
  expect(slots.map(demoHref)).toEqual([
    '/games/blossom-bounty?play=1#demo',
    '/games/tropical-treats?play=1#demo',
    '/games/harvest-haven?play=1#demo',
    '/games/frosted-feast?play=1#demo',
  ]);
  expect(slots.every((slot) => slot.id === 'tumble' && slot.family === 'slots')).toBe(true);
});

test.each(games)('links the $name demo to its game page', (game) => {
  expect(demoHref(game)).toBe('/games/' + game.id + '?play=1#demo');
});
