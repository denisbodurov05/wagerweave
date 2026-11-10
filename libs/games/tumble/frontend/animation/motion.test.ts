import { afterEach, expect, it, vi } from 'vitest';
import {
  fallPose,
  gravitySources,
  LANDING_MS,
  matchPayoutPose,
  matchPose,
  tween,
  winAnnouncementPose,
} from './motion';

afterEach(() => vi.unstubAllGlobals());

it('keeps survivor order and supplies replacements from above the board', () => {
  expect(gravitySources(5, new Set())).toEqual([0, 1, 2, 3, 4]);
  expect(gravitySources(5, new Set([0]))).toEqual([-1, 1, 2, 3, 4]);
  expect(gravitySources(5, new Set([1, 4]))).toEqual([-2, -1, 0, 2, 3]);
  expect(gravitySources(5, new Set([0, 1, 2, 3, 4]))).toEqual([-5, -4, -3, -2, -1]);
});

it('accelerates into the landing and keeps the settle small even after a long fall', () => {
  expect(fallPose(0, 300, 400, 80)).toEqual({ y: -400, sx: 1, sy: 1 });
  expect(fallPose(150, 300, 400, 80).y).toBe(-300);
  expect(fallPose(300, 300, 400, 80)).toEqual({ y: 0, sx: 1, sy: 1 });
  for (let ms = 0; ms <= LANDING_MS; ms++) {
    const short = fallPose(300 + ms, 300, 80, 80);
    expect(fallPose(300 + ms, 300, 800, 80)).toEqual(short);
    expect(Math.abs(short.y)).toBeLessThanOrEqual(2.8);
    expect(Math.abs(short.sx - 1)).toBeLessThanOrEqual(0.035);
    expect(Math.abs(short.sy - 1)).toBeLessThanOrEqual(0.07);
  }
  expect(fallPose(400, 300, 800, 80)).toEqual({ y: -0, sx: 1, sy: 1 });
  expect(fallPose(0, 0, 400, 80)).toEqual({ y: 0, sx: 1, sy: 1 });
});

it('gives matches a larger pop, then fades without a large jump', () => {
  expect(matchPose(0)).toEqual({ scale: 1, y: -0, alpha: 1, glow: 0 });
  expect(matchPose(0.34).scale).toBeCloseTo(1.15);
  for (let step = 0; step <= 100; step++) {
    const pose = matchPose(step / 100);
    expect(pose.scale).toBeLessThanOrEqual(1.15);
    expect(Math.abs(pose.y)).toBeLessThanOrEqual(0.025);
    expect(pose.alpha).toBeGreaterThanOrEqual(0);
    expect(pose.alpha).toBeLessThanOrEqual(1);
  }
  expect(matchPose(1).alpha).toBe(0);
});

it('pops the match payout in, holds it, then rises and fades out', () => {
  const start = matchPayoutPose(0);
  const peak = matchPayoutPose(0.18);
  const hold = matchPayoutPose(0.5);
  const exit = matchPayoutPose(0.85);
  expect(start.alpha).toBe(0);
  expect(start.scale).toBeLessThan(1);
  expect(peak.scale).toBeGreaterThan(1);
  expect(hold.scale).toBeCloseTo(1);
  expect(hold.alpha).toBe(1);
  expect(exit.alpha).toBeGreaterThan(0);
  expect(exit.alpha).toBeLessThan(hold.alpha);
  expect(exit.y).toBeLessThan(hold.y);
  expect(matchPayoutPose(1).alpha).toBe(0);
});

it('finishes zero-duration waves immediately and stops scheduling disposed waves', async () => {
  const frames: FrameRequestCallback[] = [];
  const raf = vi.fn((callback: FrameRequestCallback) => {
    frames.push(callback);
    return frames.length;
  });
  vi.stubGlobal('requestAnimationFrame', raf);
  const update = vi.fn();
  await tween(0, update, () => true);
  expect(update).toHaveBeenCalledExactlyOnceWith(1);
  expect(raf).not.toHaveBeenCalled();
  let alive = true;
  const wave = tween(300, update, () => alive);
  expect(raf).toHaveBeenCalledTimes(1);
  alive = false;
  frames[0](performance.now());
  await wave;
  expect(raf).toHaveBeenCalledTimes(1);
});

it('holds the win at readable size and eases in and out', () => {
  const start = winAnnouncementPose(0);
  const middle = winAnnouncementPose(0.5);
  const end = winAnnouncementPose(1);
  expect(start.alpha).toBe(0);
  expect(winAnnouncementPose(0.2).alpha).toBe(1);
  expect(middle.scale).toBeGreaterThan(1);
  expect(middle.scale).toBeLessThan(1.05);
  expect(winAnnouncementPose(0.8).alpha).toBe(1);
  expect(end.alpha).toBe(0);
  expect(start.scale).toBeLessThan(middle.scale);
  expect(end.scale).toBeLessThan(middle.scale);
});
