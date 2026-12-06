export const slots = [0, 1, 2] as const;
export type Slot = (typeof slots)[number];
export const slotNames = ['left', 'middle', 'right'] as const;

export const ballCounts = [1, 2] as const;
export type BallCount = (typeof ballCounts)[number];
export const fastShuffle = { swaps: 7, duration: 180 } as const;

const adjacentPairs = [
  [0, 1],
  [1, 2],
] as const;
const pairs = [...adjacentPairs, [0, 2]] as const;

export interface Swap {
  first: Slot;
  second: Slot;
  direction: 1 | -1;
  path: 'arc' | 'direct';
}

export function drawWinningCup(nextByte = () => crypto.getRandomValues(new Uint8Array(1))[0]!) {
  let value: number;
  // Reject the extra byte value so each of the three slots has 85 possible draws.
  do {
    value = nextByte();
  } while (value === 255);
  return slots[value % slots.length]!;
}

export function drawBallSlots(count: BallCount, draw = drawWinningCup): Slot[] {
  const slot = draw();
  return count === 1 ? [slot] : slots.filter((position) => position !== slot);
}

export function planSwaps(count: number, random = Math.random) {
  let directPasses = Math.min(count, random() < 0.5 ? 2 : 3);
  return Array.from({ length: count }, (_, index): Swap => {
    const direct = random() * (count - index) < directPasses;
    if (direct) directPasses -= 1;
    const eligiblePairs = direct ? adjacentPairs : pairs;
    const [first, second] = eligiblePairs[Math.floor(random() * eligiblePairs.length)]!;
    return { first, second, direction: random() < 0.5 ? 1 : -1, path: direct ? 'direct' : 'arc' };
  });
}

const spacing = 2.5;
export const liftHeight = 1.04;
export function slotX(slot: Slot) {
  return (slot - 1) * spacing;
}

export interface CupPose {
  x: number;
  z: number;
  lift: number;
  tilt: number;
}

export type Mark = 'found' | 'missed';
export interface BoardFrame {
  cups: CupPose[];
  balls: readonly Slot[];
  marks: Partial<Record<Slot, Mark>>;
  trails?: (CupPose & { opacity: number })[];
}

export function stillFrame(
  balls: readonly Slot[] = [],
  lifts: Partial<Record<Slot, number>> = {},
  marks: BoardFrame['marks'] = {},
): BoardFrame {
  return {
    cups: slots.map((slot) => {
      const lift = lifts[slot] ?? 0;
      return { x: slotX(slot), z: 0, lift, tilt: lift * (slot === 2 ? -0.07 : 0.07) };
    }),
    balls,
    marks,
  };
}

export function ease(progress: number) {
  return (1 - Math.cos(progress * Math.PI)) / 2;
}

export const trailOffsets = [0.04, 0.08, 0.12, 0.16, 0.2, 0.24, 0.28, 0.32] as const;

function swapPoses({ first, second, direction, path }: Swap, progress: number): [CupPose, CupPose] {
  const fraction = ease(progress);
  const arc = Math.sin(fraction * Math.PI);
  const distance = slotX(second) - slotX(first);
  const arcDepth = second - first === 2 ? 2.12 : 1.08;
  // Keep the overlapping meshes slightly staggered so their surfaces do not coincide.
  const depth = arc * direction * (path === 'direct' ? 0.18 : arcDepth);
  const lift = arc * 0.06;

  return [
    { x: slotX(first) + distance * fraction, z: depth, lift, tilt: -arc * 0.045 },
    { x: slotX(second) - distance * fraction, z: -depth, lift, tilt: arc * 0.045 },
  ];
}

export function swapFrame(swap: Swap, progress: number) {
  const frame = stillFrame();
  [frame.cups[swap.first], frame.cups[swap.second]] = swapPoses(swap, progress);
  if (progress > 0 && progress < 1) {
    const strength = Math.sin(progress * Math.PI);
    frame.trails = trailOffsets.flatMap((offset, index) => {
      const opacity = strength * (0.24 - index * 0.027);
      return swapPoses(swap, Math.max(0, progress - offset)).map((pose) => ({
        ...pose,
        opacity,
      }));
    });
  }
  return frame;
}

export function animate(duration: number, draw: (progress: number) => void, signal: AbortSignal) {
  return new Promise<boolean>((resolve) => {
    if (signal.aborted) {
      resolve(false);
      return;
    }

    let id: number;
    let start: number | undefined;
    function cancel() {
      cancelAnimationFrame(id);
      resolve(false);
    }
    function step(time: number) {
      start ??= time;
      const progress = duration === 0 ? 1 : Math.min(1, (time - start) / duration);
      draw(progress);
      if (progress === 1) {
        signal.removeEventListener('abort', cancel);
        resolve(true);
      } else {
        id = requestAnimationFrame(step);
      }
    }
    signal.addEventListener('abort', cancel, { once: true });
    id = requestAnimationFrame(step);
  });
}
