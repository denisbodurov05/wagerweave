import { useState } from 'react';
import { useRevealAutoBet } from '@wagerweave/client-common/reveal/hooks/useRevealAutoBet';
import type { useRevealRound } from '@wagerweave/client-common/reveal/hooks/useRevealRound';
import { nextMinesTile, readMinesAutoSettings, defaultMinesAutoFields } from '../model/autoBet';

export function useMinesAutoBet(
  game: ReturnType<typeof useRevealRound>,
  {
    betMinor,
    mineCount,
    availableBets,
  }: { betMinor: number; mineCount: number; availableBets?: number[] },
  canStart: boolean,
) {
  const [fields, setFields] = useState(defaultMinesAutoFields);
  const settings = readMinesAutoSettings(fields, mineCount);
  const lifecycle = useRevealAutoBet({
    game,
    setup: settings && { ...settings, betMinor, mineCount },
    canStart,
    availableBets,
    startRound: (run) => game.start(run.betMinor, run.mineCount),
    chooseMove: (run, round) =>
      round.picks.length >= run.picks
        ? { case: 'cashOut', value: true }
        : { case: 'tile', value: nextMinesTile(round.picks, run.path) },
  });
  return { fields, setFields, settings, ...lifecycle };
}
