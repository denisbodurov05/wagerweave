import { useEffect, useRef, useState } from 'react';
import {
  betAmounts,
  loadLedger,
  saveLedger,
  settleRound,
  startingBalanceMinor,
} from '../model/demo-ledger';
import type { CompletedRound, Round } from '../model/demo-ledger';
import {
  animate,
  drawBallSlots,
  ease,
  fastShuffle,
  liftHeight,
  planSwaps,
  slots,
  stillFrame,
  swapFrame,
} from '../model/round';
import type { BallCount, BoardFrame, Mark, Slot } from '../model/round';

type Phase = 'ready' | 'shuffling' | 'pick' | 'reveal' | 'result';

// The balls shown before the shuffle are independent of the drawn result.
const previewBalls = { 1: [1], 2: [0, 2] } as const;

function liftsFor(selected: readonly Slot[], lift: number) {
  return Object.fromEntries(selected.map((slot) => [slot, lift]));
}

function previewFrame(count: BallCount) {
  const balls = previewBalls[count];
  return stillFrame(balls, liftsFor(balls, liftHeight));
}

function resultFrame(round: CompletedRound, lift: number) {
  const marks: Partial<Record<Slot, Mark>> = Object.fromEntries(
    round.balls.map((slot) => [slot, 'found']),
  );
  if (!round.payoutMinor) marks[round.picked] = 'missed';
  return stillFrame(round.balls, { ...liftsFor(slots, lift), [round.picked]: liftHeight }, marks);
}

function reducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function useShellRound(draw: (frame: BoardFrame) => void) {
  const [ledger, setLedger] = useState(loadLedger);
  const lastRound = ledger.history[0];
  const [phase, setPhase] = useState<Phase>(lastRound ? 'result' : 'ready');
  const [ballCount, setBallCount] = useState<BallCount>(lastRound?.ballCount ?? 1);
  const [betIndex, setBetIndex] = useState(() => {
    const amount = lastRound?.betMinor ?? 100;
    return betAmounts.findIndex((bet) => bet === amount);
  });
  const pending = useRef<Round | null>(null);
  const motion = useRef<AbortController | null>(null);

  useEffect(() => () => motion.current?.abort(), []);

  const maxBetIndex = betAmounts.findLastIndex((bet) => bet <= ledger.balanceMinor);
  const activeBetIndex = Math.min(betIndex, Math.max(0, maxBetIndex));
  const betMinor = betAmounts[activeBetIndex]!;
  const refillNeeded = maxBetIndex < 0;
  const idle = phase === 'ready' || phase === 'result';

  function chooseBallCount(next: BallCount) {
    if (!idle || motion.current) return;
    setBallCount(next);
    if (phase === 'ready') draw(previewFrame(next));
  }

  async function shuffle() {
    if (!idle || motion.current || pending.current) return;
    if (refillNeeded) {
      const refilled = { ...ledger, balanceMinor: startingBalanceMinor };
      saveLedger(refilled);
      setLedger(refilled);
      setPhase('ready');
      draw(previewFrame(ballCount));
      return;
    }

    const controller = new AbortController();
    motion.current = controller;
    const { signal } = controller;
    const reduced = reducedMotion();
    pending.current = { betMinor, ballCount, balls: drawBallSlots(ballCount) };
    const balls = previewBalls[ballCount];

    setPhase('shuffling');
    draw(previewFrame(ballCount));
    if (!(await animate(370, () => {}, signal))) return;
    const covered = await animate(
      reduced ? 0 : 210,
      (t) => draw(stillFrame(t === 1 ? [] : balls, liftsFor(balls, liftHeight * (1 - ease(t))))),
      signal,
    );
    if (!covered) return;

    if (reduced) {
      if (!(await animate(450, () => {}, signal))) return;
    } else {
      for (const swap of planSwaps(fastShuffle.swaps)) {
        if (!(await animate(fastShuffle.duration, (t) => draw(swapFrame(swap, t)), signal))) return;
      }
    }

    draw(stillFrame());
    motion.current = null;
    setPhase('pick');
  }

  async function pick(slot: Slot) {
    const round = pending.current;
    if (!round || phase !== 'pick' || motion.current) return;
    const controller = new AbortController();
    motion.current = controller;
    const { signal } = controller;
    const reduced = reducedMotion();
    const settled = settleRound(ledger, round, slot);
    const result = settled.history[0]!;
    // Keep the settlement if the page reloads during the reveal.
    saveLedger(settled);
    setPhase('reveal');

    const chosenBall = result.payoutMinor ? [slot] : [];
    const chosenRevealed = await animate(
      reduced ? 0 : 290,
      (t) => draw(stillFrame(chosenBall, { [slot]: liftHeight * ease(t) })),
      signal,
    );
    if (!chosenRevealed) return;
    const allRevealed = await animate(
      reduced ? 0 : 265,
      (t) => draw(resultFrame(result, liftHeight * ease(t))),
      signal,
    );
    if (!allRevealed) return;

    setLedger(settled);
    pending.current = null;
    motion.current = null;
    setPhase('result');
  }

  return {
    phase,
    selection: phase === 'result' ? lastRound : undefined,
    opening: lastRound ? resultFrame(lastRound, liftHeight) : previewFrame(ballCount),
    history: ledger.history,
    balanceMinor: idle ? ledger.balanceMinor : ledger.balanceMinor - betMinor,
    betMinor,
    ballCount,
    idle,
    refillNeeded,
    canDecrease: idle && activeBetIndex > 0,
    canIncrease: idle && activeBetIndex < maxBetIndex,
    decreaseBet: () => setBetIndex(activeBetIndex - 1),
    increaseBet: () => setBetIndex(activeBetIndex + 1),
    chooseBallCount,
    shuffle,
    pick,
  };
}
