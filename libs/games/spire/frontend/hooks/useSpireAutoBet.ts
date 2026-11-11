import { useEffect, useState } from 'react';
import { Status, type SpireRisk } from '@wagerweave/contracts/mines';
import type { useRevealRound } from '@wagerweave/client-common/reveal/hooks/useRevealRound';
import {
  readSpireAutoSettings,
  settleSpireAuto,
  defaultSpireAutoFields,
  type SpireAutoFields,
  type SpireAutoRun,
} from '../model/spireAutoBet';

export function useSpireAutoBet(
  game: ReturnType<typeof useRevealRound>,
  selection: { betMinor: number; risk?: SpireRisk; columns: number; availableBets?: number[] },
  canStart: boolean,
) {
  const [fields, setFields] = useState<SpireAutoFields>(defaultSpireAutoFields);
  const [run, setRun] = useState<SpireAutoRun>();
  const active = (run?.remaining ?? 0) > 0;
  const settings = readSpireAutoSettings(fields, selection.columns);

  useEffect(() => {
    if (!run?.remaining || game.busy) return;
    if (game.needsCheck || game.error) {
      setRun({
        ...run,
        remaining: 0,
        status: 'Auto Bet stopped. Resolve the round before continuing.',
      });
      return;
    }
    const timer = window.setTimeout(() => {
      const finish = (status: string) => setRun({ ...run, remaining: 0, status });
      if (game.round?.status === Status.ACTIVE) {
        if (game.round.picks.length >= run.floor) {
          game.move({ case: 'cashOut', value: true });
        } else {
          const tile =
            game.round.picks.length * run.columns +
            (run.path?.[game.round.picks.length] ?? Math.floor(Math.random() * run.columns));
          game.move({ case: 'tile', value: tile });
        }
      } else if (game.round && game.round.roundId !== run.lastRoundId) {
        setRun(
          settleSpireAuto(
            run,
            game.round.roundId,
            game.balance,
            game.round.status === Status.CASHED_OUT,
          ),
        );
      } else if (run.stopping) {
        finish('Auto Bet stopped.');
      } else if (
        run.betMinor > 1000 ||
        (selection.availableBets && !selection.availableBets.includes(run.betMinor))
      ) {
        finish(
          run.betMinor > 1000
            ? 'Auto Bet stopped. The next bet exceeds $10.00.'
            : 'Auto Bet stopped. The next bet is unavailable for this offer.',
        );
      } else if (!canStart || game.balance < BigInt(run.betMinor)) {
        finish(
          game.balance < BigInt(run.betMinor)
            ? 'Auto Bet stopped. Not enough credits.'
            : 'Auto Bet stopped. Betting is unavailable.',
        );
      } else {
        game.start(run.betMinor, 1, run.risk);
      }
    }, 550);
    return () => window.clearTimeout(timer);
  }, [run, game, canStart, selection.availableBets]);

  function start() {
    if (active || !canStart || !settings) return;
    game.clearRound();
    setRun({
      ...settings,
      ...selection,
      baseBetMinor: selection.betMinor,
      startBalance: game.balance,
      lastRoundId: game.round?.roundId,
      stopping: false,
      status: '',
    });
  }

  function stop() {
    setRun((current) => (current ? { ...current, stopping: true } : current));
  }

  return { fields, setFields, settings, run, active, start, stop };
}
