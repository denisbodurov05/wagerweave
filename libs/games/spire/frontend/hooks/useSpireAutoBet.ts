import { useState } from 'react';
import type { SpireRisk } from '@wagerweave/contracts/mines';
import { useRevealAutoBet } from '@wagerweave/client-common/reveal/hooks/useRevealAutoBet';
import type { useRevealRound } from '@wagerweave/client-common/reveal/hooks/useRevealRound';
import { readSpireAutoSettings, defaultSpireAutoFields } from '../model/spireAutoBet';

export function useSpireAutoBet(
  game: ReturnType<typeof useRevealRound>,
  {
    betMinor,
    risk,
    columns,
    availableBets,
  }: { betMinor: number; risk?: SpireRisk; columns: number; availableBets?: number[] },
  canStart: boolean,
) {
  const [fields, setFields] = useState(defaultSpireAutoFields);
  const settings = readSpireAutoSettings(fields, columns);
  const lifecycle = useRevealAutoBet({
    game,
    setup: settings && { ...settings, betMinor, risk, columns },
    canStart,
    availableBets,
    startRound: (run) => game.start(run.betMinor, 1, run.risk),
    chooseMove: (run, round) => {
      const row = round.picks.length;
      if (row >= run.floor) return { case: 'cashOut', value: true };
      const column = run.path?.[row] ?? Math.floor(Math.random() * run.columns);
      return { case: 'tile', value: row * run.columns + column };
    },
  });
  return { fields, setFields, settings, ...lifecycle };
}
