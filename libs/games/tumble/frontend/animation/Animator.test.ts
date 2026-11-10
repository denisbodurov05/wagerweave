import { it, expect, vi } from 'vitest';
import { Animator } from './Animator';
import type { GridRenderer } from '../renderer/GridRenderer';
import type { MultiplierPayout } from '../renderer/MultiplierEffect';
import type { AudioEngine } from '@wagerweave/frontend-runtime/audio';
import { validateSkin } from '@wagerweave/frontend-runtime/skin/loader';
import manifest from '../skins/tropical-treats/skin.json';
import type { SpinResponse, TumbleTick } from '../api/types';

it('adds wins after each tumble and terminal multipliers only once', async () => {
  vi.useFakeTimers();
  const skin: unknown = manifest;
  validateSkin(skin);
  const values: number[] = [];
  const playSound = vi.fn<(cue: string, playbackRate?: number) => void>();
  const setFeatureMusic = vi.fn();
  const freeSpinsRemaining = vi.fn();
  const tick: TumbleTick = {
    grid: { columns: Array.from({ length: 6 }, () => ({ symbols: [1, 2, 3, 4, 5] })) },
    frameWin: 2,
    bombValues: [],
    explosions: [{ col: 0, row: 0 }],
  };
  const end = { ...tick, frameWin: 0, explosions: [] };
  const grid = {
    drawInstant: vi.fn(),
    explode: vi.fn().mockResolvedValue(undefined),
    animateGravity: vi.fn().mockResolvedValue(undefined),
    activateMultipliers: vi.fn(async (_payout: MultiplierPayout, apply: () => void) => {
      expect(values.at(-1)).toBe(9);
      expect(playSound).toHaveBeenLastCalledWith('multiplierMatch');
      apply();
      expect(values.at(-1)).toBe(29);
      expect(playSound).toHaveBeenLastCalledWith('multiplierExplosion');
    }),
  };
  const result: SpinResponse = {
    spinId: 'test',
    baseBet: 2,
    betCharged: 2,
    totalWin: 29,
    breakdown: { baseWin: 4, bonusWin: 25 },
    baseTimeline: [tick, tick, end],
    scatterWin: 0,
    terminalMultSum: 0,
    terminalScatters: 4,
    bonus: {
      triggered: true,
      naturalTrigger: true,
      scattersHit: 4,
      awardedSpins: 1,
      rounds: [
        { timeline: [tick, end], totalWin: 25, scatterWin: 3, terminalMultSum: 5, awardedSpins: 0 },
      ],
    },
  };
  const animator = new Animator(
    grid as unknown as GridRenderer,
    skin,
    { play: playSound, setFeatureMusic } as unknown as AudioEngine,
    {
      win: (value) => values.push(value),
      freeSpinsRemaining,
      popup: vi.fn(),
      prompt: vi.fn().mockResolvedValue(undefined),
      winScreen: vi.fn().mockResolvedValue(undefined),
    },
  );
  const playback = animator.play(result);
  await vi.runAllTimersAsync();
  await playback;
  expect(values).toEqual([0, 2, 4, 4, 6, 9, 29, 29]);
  expect(freeSpinsRemaining.mock.calls).toEqual([[1], [0], [null]]);
  expect(setFeatureMusic.mock.calls).toEqual([[true], [false]]);
  expect(grid.explode).toHaveBeenCalledTimes(3);
  expect(grid.activateMultipliers).toHaveBeenCalledExactlyOnceWith(
    { multiplier: 5, spinWin: 5, payout: 25 },
    expect.any(Function),
  );
  const cascadeCues = playSound.mock.calls.filter(
    ([cue]) => cue === 'match' || cue === 'explosion',
  );
  expect(cascadeCues.map(([cue]) => cue)).toEqual([
    'match',
    'explosion',
    'match',
    'explosion',
    'match',
    'explosion',
  ]);
  expect(cascadeCues[0]?.[1]).toBe(1);
  expect(cascadeCues[2]?.[1]).toBeGreaterThan(1);
  expect(cascadeCues[4]?.[1]).toBe(1);
  expect(cascadeCues.filter(([cue]) => cue === 'explosion').map(([, rate]) => rate)).toEqual(
    cascadeCues.filter(([cue]) => cue === 'match').map(([, rate]) => rate),
  );
  vi.useRealTimers();
});
