import { describe, it, expect, vi } from 'vitest';
import { createGameStore } from './game';
import type { SpinResponse } from '../api/types';

const result: SpinResponse = {
  spinId: 'one',
  baseBet: 1,
  totalWin: 5,
  betCharged: 1,
  breakdown: { baseWin: 5, bonusWin: 0 },
  baseTimeline: [],
  scatterWin: 0,
  terminalMultSum: 0,
  terminalScatters: 0,
  bonus: { triggered: false, naturalTrigger: false, scattersHit: 0, rounds: [], awardedSpins: 0 },
};

describe('round lifecycle', () => {
  it('locks controls until playback and settles exactly once', async () => {
    const api = vi.fn().mockResolvedValue(result);
    const store = createGameStore(api);
    store.getState().setReady(true);
    await store.getState().spin();
    expect(store.getState().phase).toBe('playing');
    expect(store.getState().credits).toBe(9999);
    await store.getState().spin();
    store.getState().setBet(5);
    store.getState().toggleChance();
    expect(api).toHaveBeenCalledTimes(1);
    expect(store.getState().betAmount).toBe(1);
    expect(store.getState().playMode).toBe('Standard');
    store.getState().setDisplayWin(2);
    expect(store.getState().displayWin).toBe(2);
    store.getState().finishPlayback();
    expect(store.getState().phase).toBe('idle');
    expect(store.getState().credits).toBe(10004);
    store.getState().finishPlayback();
    expect(store.getState().credits).toBe(10004);
  });
  it('refunds a failed demo request and stops autoplay', async () => {
    const store = createGameStore(vi.fn().mockRejectedValue(new Error('Network failed')));
    store.getState().setReady(true);
    store.getState().setAutoplay(10);
    await store.getState().spin();
    expect(store.getState().credits).toBe(10000);
    expect(store.getState().phase).toBe('idle');
    expect(store.getState().autoplay).toBe(0);
    expect(store.getState().error).toBe('Network failed');
  });
  it('restores the live win after exiting replay', async () => {
    const store = createGameStore(vi.fn().mockResolvedValue(result));
    store.getState().setReady(true);
    await store.getState().spin();
    store.getState().finishPlayback();
    store.getState().replayRound({ ...result, totalWin: 20 }, 'tropical-treats');
    store.getState().setDisplayWin(10);
    store.getState().finishPlayback();
    expect(store.getState().displayWin).toBe(5);
    expect(store.getState().credits).toBe(10004);
  });
  it('does not submit before scene readiness or behind a prompt', async () => {
    const api = vi.fn().mockResolvedValue(result);
    const store = createGameStore(api);
    await store.getState().spin();
    expect(api).not.toHaveBeenCalled();
    store.getState().setReady(true);
    store.getState().setPrompt({ kind: 'featureBuyConfirm', values: {} });
    await store.getState().spin();
    expect(api).not.toHaveBeenCalled();
  });
  it('rejects invalid bets and preserves a round result on animation failure', async () => {
    const store = createGameStore(vi.fn().mockResolvedValue(result));
    store.getState().setReady(true);
    store.getState().setBet(Number.NaN);
    store.getState().setBet(3);
    expect(store.getState().betAmount).toBe(1);
    await store.getState().spin();
    store.getState().finishPlayback('Playback failed');
    expect(store.getState().credits).toBe(10004);
    expect(store.getState().error).toBe('Playback failed');
  });
});
