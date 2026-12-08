import { useEffect, useRef, useState } from 'react';
import { GameMode } from '@wagerweave/contracts';
import { RoundStatus, type Round as ServerRound } from '@wagerweave/contracts/rgs';
import type { SandboxAccount } from '@wagerweave/client-common/sandbox';
import {
  betAmounts,
  loadLedger,
  saveLedger,
  settleRound,
  startingBalanceMinor,
  type Round,
} from '../model/demo-ledger';
import {
  ballMode,
  operatorResult,
  type OperatorResult,
  type PlayedRound,
} from '../model/operator-round';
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
  type BallCount,
  type BoardFrame,
  type Mark,
  type Slot,
} from '../model/round';

type Phase = 'ready' | 'shuffling' | 'pick' | 'reveal' | 'result' | 'check' | 'checking';
type Draw = (frame: BoardFrame) => void;

// The balls shown before the shuffle are independent of the drawn result.
const previewBalls = { 1: [1], 2: [0, 2] } as const;
const historyLimit = 20;

function liftsFor(selected: readonly Slot[], lift: number) {
  return Object.fromEntries(selected.map((slot) => [slot, lift]));
}

function previewFrame(count: BallCount) {
  const balls = previewBalls[count];
  return stillFrame(balls, liftsFor(balls, liftHeight));
}

function resultFrame(round: PlayedRound, lift: number) {
  const marks: Partial<Record<Slot, Mark>> = Object.fromEntries(
    round.balls.map((slot) => [slot, 'found']),
  );
  if (!round.payoutMinor) marks[round.picked] = 'missed';
  return stillFrame(round.balls, { ...liftsFor(slots, lift), [round.picked]: liftHeight }, marks);
}

function reducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

async function playShuffle(draw: Draw, count: BallCount, signal: AbortSignal) {
  const reduced = reducedMotion();
  const balls = previewBalls[count];
  draw(previewFrame(count));
  if (!(await animate(370, () => {}, signal))) return false;
  const covered = await animate(
    reduced ? 0 : 210,
    (t) => draw(stillFrame(t === 1 ? [] : balls, liftsFor(balls, liftHeight * (1 - ease(t))))),
    signal,
  );
  if (!covered) return false;
  if (reduced) return animate(450, () => {}, signal);
  for (const swap of planSwaps(fastShuffle.swaps)) {
    if (!(await animate(fastShuffle.duration, (t) => draw(swapFrame(swap, t)), signal)))
      return false;
  }
  return true;
}

async function playReveal(draw: Draw, result: PlayedRound, signal: AbortSignal) {
  const reduced = reducedMotion();
  const slot = result.picked;
  const chosenBall = result.payoutMinor ? [slot] : [];
  const chosenRevealed = await animate(
    reduced ? 0 : 290,
    (t) => draw(stillFrame(chosenBall, { [slot]: liftHeight * ease(t) })),
    signal,
  );
  return (
    chosenRevealed &&
    (await animate(
      reduced ? 0 : 265,
      (t) => draw(resultFrame(result, liftHeight * ease(t))),
      signal,
    ))
  );
}

export function useShellRound(draw: Draw, sandbox: SandboxAccount | null) {
  const [demo, setDemo] = useState(() => (sandbox ? null : loadLedger()));
  const [operatorBalance, setOperatorBalance] = useState(sandbox?.session.balanceMinor ?? 0n);
  const [operatorHistory, setOperatorHistory] = useState<OperatorResult[]>([]);
  const [selection, setSelection] = useState<PlayedRound | undefined>(demo?.history[0]);
  const [phase, setPhase] = useState<Phase>(() =>
    sandbox?.hasPending() ? 'check' : selection ? 'result' : 'ready',
  );
  const initialRound =
    sandbox?.session.pendingRound?.game === 'shell' ? sandbox.session.pendingRound : undefined;
  const [ballCount, setBallCount] = useState<BallCount>(
    () => ballMode(initialRound?.shellBallCount) ?? selection?.ballCount ?? 1,
  );
  const stakes = sandbox ? sandbox.bets.map((bet) => Math.round(bet * 100)) : betAmounts;
  const [betIndex, setBetIndex] = useState(() =>
    Math.max(0, stakes.indexOf(selection?.betMinor ?? 100)),
  );
  const [activeStake, setActiveStake] = useState(
    () => initialRound && Number(initialRound.wagerMinor),
  );
  const [error, setError] = useState('');
  const [historyStatus, setHistoryStatus] = useState('');
  const demoRound = useRef<Round | null>(null);
  const operatorRound = useRef<string | null>(null);
  const motion = useRef<AbortController | null>(null);
  const historyRequest = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      motion.current?.abort();
      historyRequest.current?.abort();
    },
    [],
  );

  const balance = demo?.balanceMinor ?? operatorBalance;
  const maxBetIndex = stakes.findLastIndex((bet) => bet <= balance);
  const activeBetIndex = Math.min(betIndex, Math.max(0, maxBetIndex));
  const betMinor = activeStake ?? stakes[activeBetIndex]!;
  const idle = phase === 'ready' || phase === 'result';
  const refillNeeded = Boolean(demo) && maxBetIndex < 0;
  const unavailable = sandbox && !sandbox.session.offer.enabled;
  const canShuffle = idle && !unavailable && (maxBetIndex >= 0 || refillNeeded);

  function chooseBallCount(next: BallCount) {
    if (!idle || motion.current) return;
    setBallCount(next);
    if (phase === 'ready') draw(previewFrame(next));
  }

  function restoreIdle() {
    operatorRound.current = null;
    setActiveStake(undefined);
    setPhase(selection ? 'result' : 'ready');
    draw(selection ? resultFrame(selection, liftHeight) : previewFrame(ballCount));
  }

  function reportFailure(reason: unknown) {
    setError(reason instanceof Error ? reason.message : 'The round could not be verified.');
    if (sandbox?.hasPending()) {
      draw(stillFrame());
      setPhase('check');
    } else {
      restoreIdle();
    }
  }

  function observeRound(round: ServerRound, balance = round.balanceAfterMinor) {
    const accepted = round.summary;
    if (balance !== undefined) setOperatorBalance(balance);
    if (accepted?.game !== 'shell') {
      throw new Error('Open the original game from your operator to finish your pending round.');
    }
    const count = ballMode(accepted.shellBallCount);
    if (!count) throw new Error('The server did not return the Shell ball count.');
    setBallCount(count);
    const stake = Number(accepted.wagerMinor);
    const matchingBet = stakes.indexOf(stake);
    if (matchingBet >= 0) setBetIndex(matchingBet);
    if (accepted.status === RoundStatus.PENDING) {
      setActiveStake(stake);
      operatorRound.current = round.shellCanPick ? accepted.id : null;
      if (!round.shellCanPick) {
        draw(stillFrame());
        setPhase('check');
      }
      return;
    }
    operatorRound.current = null;
    setActiveStake(undefined);
    if (accepted.status === RoundStatus.SETTLED) {
      const result = operatorResult(round);
      setOperatorHistory((current) =>
        [result, ...current.filter(({ id }) => id !== result.id)].slice(0, historyLimit),
      );
      return result;
    }
    restoreIdle();
    setError(
      accepted.status === RoundStatus.REJECTED
        ? 'The wallet declined this bet.'
        : 'The wager was returned to your wallet.',
    );
  }

  async function shuffle() {
    if (!canShuffle || motion.current || demoRound.current || operatorRound.current) return;
    setError('');
    if (demo && refillNeeded) {
      const refilled = { ...demo, balanceMinor: startingBalanceMinor };
      saveLedger(refilled);
      setDemo(refilled);
      setPhase('ready');
      draw(previewFrame(ballCount));
      return;
    }

    const controller = new AbortController();
    motion.current = controller;
    setPhase('shuffling');
    try {
      if (sandbox) {
        const round = await sandbox.spin({
          mode: GameMode.NORMAL,
          bet: betMinor / 100,
          shellBallCount: ballCount,
        });
        if (controller.signal.aborted) return;
        const result = observeRound(round);
        if (result) {
          setSelection(result);
          draw(resultFrame(result, liftHeight));
          setPhase('result');
          return;
        }
        if (!operatorRound.current) return;
      } else {
        demoRound.current = { betMinor, ballCount, balls: drawBallSlots(ballCount) };
      }
      if (!(await playShuffle(draw, ballCount, controller.signal))) return;
      draw(stillFrame());
      setPhase('pick');
    } catch (reason) {
      if (!controller.signal.aborted) reportFailure(reason);
    } finally {
      motion.current = null;
    }
  }

  async function pick(slot: Slot) {
    if (phase !== 'pick' || motion.current) return;
    const controller = new AbortController();
    motion.current = controller;
    setError('');
    setPhase('reveal');
    try {
      let result: PlayedRound | undefined;
      let settledDemo: typeof demo = null;
      if (sandbox && operatorRound.current) {
        const response = await sandbox.moveShell({ roundId: operatorRound.current, cup: slot });
        if (controller.signal.aborted) return;
        result = observeRound(response);
        if (!result && operatorRound.current) setPhase('pick');
      } else if (demo && demoRound.current) {
        settledDemo = settleRound(demo, demoRound.current, slot);
        result = settledDemo.history[0]!;
        // Keep the settlement if the page reloads during the reveal.
        saveLedger(settledDemo);
      }
      if (!result || !(await playReveal(draw, result, controller.signal))) return;
      if (settledDemo) setDemo(settledDemo);
      setSelection(result);
      demoRound.current = null;
      setPhase('result');
    } catch (reason) {
      if (!controller.signal.aborted) reportFailure(reason);
    } finally {
      motion.current = null;
    }
  }

  async function checkRound() {
    if (!sandbox || motion.current) return;
    const controller = new AbortController();
    motion.current = controller;
    setError('');
    setPhase('checking');
    try {
      const { round, balanceMinor } = await sandbox.resume();
      if (controller.signal.aborted) return;
      const result = observeRound(round, balanceMinor);
      if (result) {
        setSelection(result);
        draw(resultFrame(result, liftHeight));
        setPhase('result');
      } else if (operatorRound.current) {
        draw(stillFrame());
        setPhase('pick');
      }
    } catch (reason) {
      if (!controller.signal.aborted) reportFailure(reason);
    } finally {
      motion.current = null;
    }
  }

  async function refreshHistory() {
    if (!sandbox || historyRequest.current) return;
    const request = new AbortController();
    historyRequest.current = request;
    setHistoryStatus('Loading round history…');
    try {
      const page = await sandbox.history('', request.signal);
      const latest = page.rounds
        .filter((round) => round.status === RoundStatus.SETTLED)
        .slice(0, historyLimit);
      const results = await Promise.all(
        latest.map(async ({ id }) => {
          const response = await sandbox.getRound(id, request.signal);
          if (!response.round) throw new Error('Missing Shell round.');
          return operatorResult(response.round);
        }),
      );
      if (request.signal.aborted) return;
      setOperatorHistory(results);
      setHistoryStatus('');
    } catch {
      if (!request.signal.aborted)
        setHistoryStatus('Round history could not be loaded. Reopen to retry.');
    } finally {
      historyRequest.current = null;
    }
  }

  return {
    phase,
    selection: phase === 'result' ? selection : undefined,
    opening:
      phase === 'check'
        ? stillFrame()
        : selection
          ? resultFrame(selection, liftHeight)
          : previewFrame(ballCount),
    history: demo?.history ?? operatorHistory,
    historyStatus,
    refreshHistory,
    balanceMinor: demo && !idle ? demo.balanceMinor - betMinor : balance,
    betMinor,
    ballCount,
    idle,
    refillNeeded,
    canShuffle,
    notice:
      error ||
      (unavailable && idle
        ? 'This offer is disabled.'
        : !canShuffle && idle
          ? 'Not enough credits.'
          : ''),
    canDecrease: idle && activeBetIndex > 0,
    canIncrease: idle && activeBetIndex < maxBetIndex,
    decreaseBet: () => setBetIndex(activeBetIndex - 1),
    increaseBet: () => setBetIndex(activeBetIndex + 1),
    chooseBallCount,
    shuffle,
    pick,
    checkRound,
  };
}
