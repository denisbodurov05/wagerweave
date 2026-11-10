import { createClient } from '@connectrpc/connect';
import { createGrpcWebTransport } from '@connectrpc/connect-web';
import { GameMode, TumbleService } from '@wagerweave/contracts';
import type { SpinRequest, SpinResponse, TumbleTick } from './types';
import type { SpinResponse as ProtoSpin, TumbleTick as ProtoTick } from '@wagerweave/contracts';

export function rpcBaseURL() {
  return new URL(import.meta.env.VITE_RPC_BASE_URL || '/rpc', window.location.origin).href;
}

export function gameTransport() {
  return createGrpcWebTransport({
    baseUrl: rpcBaseURL(),
  });
}

function tick(t: ProtoTick): TumbleTick {
  if (!t.grid || t.grid.columns.length !== 6 || t.grid.columns.some((c) => c.symbols.length !== 5))
    throw new Error('Engine returned an invalid grid');
  return {
    grid: { columns: t.grid.columns.map((c) => ({ symbols: c.symbols })) },
    frameWin: t.frameWin,
    bombValues: t.bombValues,
    explosions: t.explosions.map((c) => ({ col: c.col, row: c.row })),
  };
}

export async function spin(request: SpinRequest): Promise<SpinResponse> {
  const res = await createClient(TumbleService, gameTransport()).spin(
    { mode: request.mode as GameMode, bet: request.bet },
    { timeoutMs: 10_000 },
  );
  return decodeSpin(res, request.bet);
}

export function decodeSpin(res: ProtoSpin, baseBet: number): SpinResponse {
  if (
    !res.breakdown ||
    !res.bonus ||
    !Number.isFinite(res.totalWin) ||
    res.totalWin < 0 ||
    res.baseBet !== baseBet
  )
    throw new Error('Engine returned an invalid round');
  return {
    spinId: res.spinId,
    baseBet: res.baseBet,
    totalWin: res.totalWin,
    betCharged: res.betCharged,
    breakdown: { baseWin: res.breakdown.baseWin, bonusWin: res.breakdown.bonusWin },
    baseTimeline: res.baseTimeline.map(tick),
    scatterWin: res.scatterWin,
    terminalMultSum: res.terminalMultSum,
    terminalScatters: res.terminalScatters,
    bonus: {
      triggered: res.bonus.triggered,
      naturalTrigger: res.bonus.naturalTrigger,
      scattersHit: res.bonus.scattersHit,
      awardedSpins: res.bonus.awardedSpins,
      rounds: res.bonus.rounds.map((r) => ({
        timeline: r.timeline.map(tick),
        totalWin: r.totalWin,
        scatterWin: r.scatterWin,
        terminalMultSum: r.terminalMultSum,
        awardedSpins: r.awardedSpins,
      })),
    },
  };
}
