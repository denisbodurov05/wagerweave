import { useState } from 'react';
import { Status, Variant } from '@wagerweave/contracts/mines';
import type { SandboxAccount } from '@wagerweave/client-common/sandbox';
import { useRevealRound } from '@wagerweave/client-common/reveal/hooks/useRevealRound';
import { resizeMinesPath } from '../model/autoBet';
import { useMinesAutoBet } from './useMinesAutoBet';

export function useMinesGame(sandbox: SandboxAccount | null, play: (hit: boolean) => void) {
  const game = useRevealRound(sandbox, play, Variant.CASINO);
  const [bet, setBet] = useState((sandbox?.bets[0] ?? 1).toFixed(2));
  const [mines, setMines] = useState(3);
  const [tab, setTab] = useState<'manual' | 'auto'>('manual');
  const { round, balance, busy, needsCheck } = game;
  const active = round?.status === Status.ACTIVE;
  const stake = Math.round(Number(bet) * 100);
  const validStake =
    Number.isFinite(stake) &&
    stake >= 100 &&
    stake <= 1000 &&
    stake % 10 === 0 &&
    Math.abs(Number(bet) * 100 - stake) < 1e-7 &&
    (!sandbox || sandbox.bets.includes(stake / 100));
  const canStart =
    !busy &&
    !needsCheck &&
    !active &&
    validStake &&
    BigInt(validStake ? stake : 0) <= balance &&
    sandbox?.session.offer.enabled !== false;
  const auto = useMinesAutoBet(
    game,
    {
      betMinor: stake,
      mineCount: mines,
      availableBets: sandbox?.bets.map((value) => Math.round(value * 100)),
    },
    canStart,
  );
  const locked = busy || needsCheck || active || auto.active;
  const confirmedCashout =
    round?.status === Status.CASHED_OUT && !busy && !needsCheck && !game.error;
  const fields = {
    bet: auto.active
      ? ((auto.run?.betMinor ?? stake) / 100).toFixed(2)
      : active
        ? (Number(round.betMinor) / 100).toFixed(2)
        : bet,
    setBet,
    mines: active || needsCheck ? (round?.mineCount ?? mines) : mines,
    setMines: (value: number) => {
      setMines(value);
      const count = Math.max(1, Math.min(25 - value, Number(auto.fields.picks) || 1));
      auto.setFields({
        ...auto.fields,
        picks: String(count),
        path: resizeMinesPath(auto.fields.path, count),
      });
      game.clearRound();
    },
    locked,
  };
  return { game, auto, tab, setTab, stake, validStake, canStart, locked, confirmedCashout, fields };
}
