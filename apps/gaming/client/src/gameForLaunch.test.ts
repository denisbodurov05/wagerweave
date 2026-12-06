import { expect, test } from 'vitest';
import { gameForLaunch } from './gameForLaunch';

test.each(['tumble', 'plinko', 'mines', 'spire', 'blackjack', 'hilo', 'wheel'])(
  'routes a guest launch to %s',
  (game) => {
    expect(gameForLaunch(game)).toBe(game);
  },
);

test('defaults to Tumble when the launch does not specify a game', () => {
  expect(gameForLaunch(null)).toBe('tumble');
});

test('routes a sandbox launch to the game on the accepted offer', () => {
  expect(gameForLaunch('hilo', 'blackjack')).toBe('blackjack');
});

test('rejects an unsupported guest game or sandbox offer', () => {
  expect(() => gameForLaunch('retired-game')).toThrow('This game is unavailable.');
  expect(() => gameForLaunch('tumble', 'retired-game')).toThrow('This game is unavailable.');
});
