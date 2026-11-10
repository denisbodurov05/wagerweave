export const LANDING_MS = 100;

const clamp = (t: number) => Math.max(0, Math.min(t, 1));
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Destination rows map to surviving rows, preceded by a stack above the board. */
export function gravitySources(rows: number, removed: Set<number>): number[] {
  const kept = Array.from({ length: rows }, (_, r) => r).filter((r) => !removed.has(r));
  const incoming = rows - kept.length;
  return [...Array.from({ length: incoming }, (_, r) => r - incoming), ...kept];
}

export function fallPose(elapsed: number, flight: number, distance: number, cellSize: number) {
  if (elapsed < flight) {
    const t = clamp(elapsed / flight);
    return { y: -distance * (1 - t * t), sx: 1, sy: 1 };
  }
  const t = clamp((elapsed - flight) / LANDING_MS);
  // A small, damped compression, independent of the distance fallen.
  const settle = Math.sin(t * Math.PI * 2) * (1 - t) ** 2;
  return { y: cellSize * 0.035 * settle, sx: 1 + 0.035 * settle, sy: 1 - 0.07 * settle };
}

export function matchPose(t: number) {
  const anticipation = smooth(clamp(t / 0.34));
  const release = smooth(clamp((t - 0.34) / 0.66));
  return {
    scale: 1 + 0.15 * anticipation - 0.425 * release,
    y: -0.025 * release,
    alpha: (1 - release) ** 1.4,
    glow: Math.sin(Math.PI * clamp(t)) ** 2,
  };
}

export function matchPayoutPose(progress: number) {
  const enter = smooth(clamp(progress / 0.18));
  const settle = smooth(clamp((progress - 0.29) / 0.17));
  const exit = smooth(clamp((progress - 0.68) / 0.32));
  return {
    scale: 0.78 + 0.33 * enter - 0.11 * settle - 0.06 * exit,
    alpha: enter * (1 - exit),
    y: -6 * enter - 24 * exit,
  };
}

export function winAnnouncementPose(progress: number) {
  const enter = smooth(clamp(progress / 0.16));
  const exit = smooth(clamp((progress - 0.83) / 0.17));
  const breath = Math.sin(Math.PI * clamp((progress - 0.16) / 0.67)) ** 2;
  return {
    scale: 0.86 + 0.14 * enter + 0.035 * breath - 0.12 * exit,
    alpha: enter * (1 - exit),
  };
}

/** One frame callback for the whole wave, including an exact final pose. */
export function tween(
  duration: number,
  update: (t: number) => void,
  alive: () => boolean,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const start = performance.now();
    const frame = () => {
      if (!alive()) return resolve();
      try {
        const t = duration <= 0 ? 1 : Math.min((performance.now() - start) / duration, 1);
        update(t);
        if (t >= 1) resolve();
        else requestAnimationFrame(frame);
      } catch (error) {
        reject(error);
      }
    };
    frame();
  });
}
