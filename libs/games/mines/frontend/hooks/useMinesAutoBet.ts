import { useEffect, useState } from 'react';
import { Status } from '@wagerweave/contracts/mines';
import type { useRevealRound } from '@wagerweave/client-common/reveal/hooks/useRevealRound';
import {
  nextMinesTile,
  readMinesAutoSettings,
  settleMinesAuto,
  defaultMinesAutoFields,
  type MinesAutoFields,
  type MinesAutoRun,
} from '../model/autoBet';

export function useMinesAutoBet(
  game: ReturnType<typeof useRevealRound>,
  selection: { betMinor: number; mineCount: number; availableBets?: number[] },
  canStart: boolean,
) {
  const [fields, setFields] = useState<MinesAutoFields>(defaultMinesAutoFields);
  const [run, setRun] = useState<MinesAutoRun>();
  const active = (run?.remaining ?? 0) > 0;
  const settings = readMinesAutoSettings(fields, selection.mineCount);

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
        if (game.round.picks.length >= run.picks) {
          game.move({ case: 'cashOut', value: true });
        } else {
          const tile = nextMinesTile(game.round.picks, run.path);
          game.move({ case: 'tile', value: tile });
        }
      } else if (game.round && game.round.roundId !== run.lastRoundId) {
        setRun(
          settleMinesAuto(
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
        game.start(run.betMinor, run.mineCount);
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
