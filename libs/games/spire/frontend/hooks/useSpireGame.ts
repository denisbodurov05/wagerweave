import { useState } from 'react';
import { SpireRisk, Status, Variant } from '@wagerweave/contracts/mines';
import type { SandboxAccount } from '@wagerweave/client-common/sandbox';
import { useRevealRound } from '@wagerweave/client-common/reveal/hooks/useRevealRound';
import { useSpireAutoBet } from './useSpireAutoBet';
import { spireLayout } from '../model/spireRisk';
export function useSpireGame(sandbox: SandboxAccount | null, play: (hit: boolean) => void) {
  const game = useRevealRound(sandbox, play, Variant.SPIRE);
  const { round, balance, busy, needsCheck } = game;
  const [bet, setBet] = useState((sandbox?.bets[0] ?? 1).toFixed(2));
  const [risk, setRisk] = useState(SpireRisk.MEDIUM);
  const [tab, setTab] = useState<'manual' | 'auto'>('manual');
  const active = round?.status === Status.ACTIVE;
  const confirmedCashout =
    round?.status === Status.CASHED_OUT && !busy && !needsCheck && !game.error;
  const legacyOffer = sandbox?.session.offer.mathVersion === 'spire-3x8-v1';
  const layout = spireLayout(
    round ? round.spireRisk : legacyOffer ? undefined : risk,
    round?.mineCount,
  );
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
  const auto = useSpireAutoBet(
    game,
    {
      betMinor: stake,
      risk: legacyOffer ? undefined : risk,
      columns: layout.columns,
      availableBets: sandbox?.bets.map((value) => Math.round(value * 100)),
    },
    canStart,
  );
  const locked = busy || needsCheck || active || auto.active;
  const autoStatus = auto.active
    ? auto.run?.stopping
      ? 'Finishing current climb…'
      : `${auto.run?.remaining} climbs left · floor ${auto.run?.floor}`
    : tab === 'auto'
      ? auto.run?.status
      : '';
  const fields = {
    bet: auto.active
      ? ((auto.run?.betMinor ?? stake) / 100).toFixed(2)
      : active
        ? (Number(round.betMinor) / 100).toFixed(2)
        : bet,
    setBet,
    risk: layout.value,
    selectRisk: (value: SpireRisk) => {
      if (value !== risk)
        auto.setFields({ ...auto.fields, customPath: false, path: Array<number>(8).fill(0) });
      setRisk(value);
      game.clearRound();
    },
    locked,
    legacyOffer,
    safe: layout.safe,
    columns: layout.columns,
  };

  return {
    game,
    auto,
    tab,
    setTab,
    stake,
    validStake,
    canStart,
    locked,
    confirmedCashout,
    layout,
    fields,
    autoStatus,
    legacyOffer,
    risk,
  };
}
