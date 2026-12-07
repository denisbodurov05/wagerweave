import { useEffect, useEffectEvent, useState } from 'react';
import { Status, type MoveRequest } from '@wagerweave/contracts/mines';
import { settleAutoBet, type AutoBetRun } from '../model/autoBet';
import type { useRevealRound } from './useRevealRound';

type Game = Pick<
  ReturnType<typeof useRevealRound>,
  'balance' | 'busy' | 'needsCheck' | 'error' | 'round' | 'clearRound' | 'move'
>;
type Round = NonNullable<Game['round']>;
type SetupFields = Pick<
  AutoBetRun,
  'betMinor' | 'remaining' | 'loss' | 'profit' | 'winIncrease' | 'lossIncrease'
>;
type Run<Setup extends SetupFields> = AutoBetRun & Setup;

const settleError = 'Auto Bet stopped. Resolve the round before continuing.';

export function useRevealAutoBet<Setup extends SetupFields>({
  game,
  setup,
  canStart,
  availableBets,
  startRound,
  chooseMove,
}: {
  game: Game;
  setup: Setup | undefined;
  canStart: boolean;
  availableBets?: readonly number[];
  startRound: (run: Run<Setup>) => void;
  chooseMove: (run: Run<Setup>, round: Round) => MoveRequest['action'];
}) {
  const [run, setRun] = useState<Run<Setup>>();
  const active = (run?.remaining ?? 0) > 0;
  const advance = useEffectEvent((scheduled: Run<Setup>) => {
    if (run !== scheduled || game.busy || game.needsCheck || game.error) return;
    const finish = (status: string) => setRun({ ...scheduled, remaining: 0, status });
    const round = game.round;

    if (round?.status === Status.ACTIVE) {
      game.move(chooseMove(scheduled, round));
    } else if (round && round.roundId !== scheduled.lastRoundId) {
      setRun(
        settleAutoBet(scheduled, round.roundId, game.balance, round.status === Status.CASHED_OUT),
      );
    } else if (scheduled.stopping) {
      finish('Auto Bet stopped.');
    } else if (scheduled.betMinor > 1000) {
      finish('Auto Bet stopped. The next bet exceeds $10.00.');
    } else if (availableBets && !availableBets.includes(scheduled.betMinor)) {
      finish('Auto Bet stopped. The next bet is unavailable for this offer.');
    } else if (game.balance < BigInt(scheduled.betMinor)) {
      finish('Auto Bet stopped. Not enough credits.');
    } else if (!canStart) {
      finish('Auto Bet stopped. Betting is unavailable.');
    } else {
      startRound(scheduled);
    }
  });

  useEffect(() => {
    if (!run?.remaining || game.busy) return;
    if (game.needsCheck || game.error) {
      setRun({ ...run, remaining: 0, status: settleError });
      return;
    }
    const timer = window.setTimeout(() => advance(run), 550);
    return () => window.clearTimeout(timer);
  }, [run, game.busy, game.error, game.needsCheck, game.round]);

  function start() {
    if (active || !canStart || !setup) return;
    game.clearRound();
    setRun({
      ...setup,
      baseBetMinor: setup.betMinor,
      startBalance: game.balance,
      lastRoundId: game.round?.roundId,
      stopping: false,
      status: '',
    });
  }

  function stop() {
    setRun((current) => (current ? { ...current, stopping: true } : current));
  }

  return { run, active, start, stop };
}
