import { Code, ConnectError, createClient } from '@connectrpc/connect';
import { GameMode } from '@wagerweave/contracts';
import type { MoveRequest as CardMove } from '@wagerweave/contracts/cards';
import { SpireRisk, type MoveRequest } from '@wagerweave/contracts/mines';
import type { DropOptions } from '@wagerweave/contracts/plinko';
import {
  PlayerService,
  RoundStatus,
  type Offer,
  type Round,
  type Session,
} from '@wagerweave/contracts/rgs';
import { gameTransport, rpcBaseURL } from './rpc';

const sessionKey = 'wagerweave.sandbox.session';
const pendingKey = 'wagerweave.sandbox.pending';

type PlinkoOptions = Pick<DropOptions, 'rows' | 'risk' | 'balls'>;
export type BlackjackSeatWager = { seat: number; betMinor: number };

type Intent = {
  requestId: string;
  mode: GameMode;
  baseBetMinor: number;
  plinkoOptions?: PlinkoOptions;
  mineCount?: number;
  spireRisk?: SpireRisk;
  shellBallCount?: number;
  blackjackWagers?: BlackjackSeatWager[];
};

function storedIntent(): Intent | null {
  const raw = sessionStorage.getItem(pendingKey);
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<Intent> | null;
    if (
      value &&
      typeof value.requestId === 'string' &&
      /^[\da-f-]{36}$/i.test(value.requestId) &&
      (value.mode === GameMode.NORMAL ||
        value.mode === GameMode.DOUBLE_CHANCE ||
        value.mode === GameMode.FEATURE_BUY) &&
      typeof value.baseBetMinor === 'number' &&
      Number.isSafeInteger(value.baseBetMinor) &&
      value.baseBetMinor > 0 &&
      (value.mineCount === undefined ||
        (Number.isInteger(value.mineCount) && value.mineCount >= 1 && value.mineCount <= 24)) &&
      (value.spireRisk === undefined ||
        value.spireRisk === SpireRisk.LOW ||
        value.spireRisk === SpireRisk.MEDIUM ||
        value.spireRisk === SpireRisk.HIGH) &&
      (value.shellBallCount === undefined ||
        value.shellBallCount === 1 ||
        value.shellBallCount === 2) &&
      (value.blackjackWagers === undefined ||
        (Array.isArray(value.blackjackWagers) &&
          value.blackjackWagers.length >= 1 &&
          value.blackjackWagers.length <= 5 &&
          value.blackjackWagers.every(
            (bet, index, bets) =>
              bet &&
              Number.isInteger(bet.seat) &&
              bet.seat > (bets[index - 1]?.seat ?? 0) &&
              bet.seat <= 5 &&
              Number.isSafeInteger(bet.betMinor) &&
              bet.betMinor > 0,
          ) &&
          value.blackjackWagers[0]?.betMinor === value.baseBetMinor)) &&
      (value.plinkoOptions === undefined ||
        (value.plinkoOptions &&
          Number.isInteger(value.plinkoOptions.rows) &&
          Number.isInteger(value.plinkoOptions.risk) &&
          Number.isInteger(value.plinkoOptions.balls)))
    ) {
      return {
        requestId: value.requestId,
        mode: value.mode,
        baseBetMinor: value.baseBetMinor,
        plinkoOptions: value.plinkoOptions,
        mineCount: value.mineCount,
        spireRisk: value.spireRisk,
        shellBallCount: value.shellBallCount,
        blackjackWagers: value.blackjackWagers,
      };
    }
  } catch {
    // A stale browser entry can be recovered through server-side round history.
  }
  sessionStorage.removeItem(pendingKey);
  return null;
}

export function dollars(minor: bigint) {
  const amount = Number(minor);
  if (!Number.isSafeInteger(amount)) throw new Error('Balance is outside the display range');
  return amount / 100;
}

export type SandboxAccount = ReturnType<typeof account>;

function account(token: string, session: Session & { offer: Offer }) {
  const api = createClient(PlayerService, gameTransport());
  const options = { headers: { Authorization: `Bearer ${token}` }, timeoutMs: 13_000 };
  const bets = session.offer.wagers
    .filter((w) => w.mode === GameMode.NORMAL)
    .map((w) => dollars(w.baseBetMinor));
  if (bets.length === 0) throw new Error('This sandbox offer has no available stakes.');
  let pendingRoundId = session.pendingRound?.id;

  function observe(round: Round | undefined): Round {
    if (!round?.summary)
      throw new Error('Could not verify the round. Check its status before spinning again.');
    if (round.summary.status === RoundStatus.PENDING) pendingRoundId = round.summary.id;
    else {
      pendingRoundId = undefined;
      sessionStorage.removeItem(pendingKey);
    }
    return round;
  }

  async function submit(intent: Intent): Promise<Round | undefined> {
    try {
      const { blackjackWagers, ...request } = intent;
      const response = await api.spin(
        {
          ...request,
          baseBetMinor: BigInt(intent.baseBetMinor),
          blackjackWagers: blackjackWagers && {
            bets: blackjackWagers.map(({ seat, betMinor }) => ({
              seat,
              betMinor: BigInt(betMinor),
            })),
          },
        },
        options,
      );
      return response.round;
    } catch (error) {
      if (
        error instanceof ConnectError &&
        [
          Code.InvalidArgument,
          Code.AlreadyExists,
          Code.FailedPrecondition,
          Code.PermissionDenied,
          Code.Unauthenticated,
        ].includes(error.code)
      ) {
        sessionStorage.removeItem(pendingKey);
        if (error.code === Code.FailedPrecondition) {
          const current = await api.getSession({}, options).catch(() => null);
          pendingRoundId = current?.session?.pendingRound?.id;
        }
      }
      throw error;
    }
  }

  return {
    session,
    bets,
    hasPending: () => !!pendingRoundId || storedIntent() !== null,
    cost: (bet: number, mode: GameMode) => {
      const wager = session.offer.wagers.find(
        (w) => w.mode === mode && dollars(w.baseBetMinor) === bet,
      );
      return wager ? dollars(wager.wagerMinor) : undefined;
    },
    spin: async (request: {
      mode: number;
      bet: number;
      plinkoOptions?: PlinkoOptions;
      mineCount?: number;
      spireRisk?: SpireRisk;
      shellBallCount?: number;
      blackjackWagers?: BlackjackSeatWager[];
    }) => {
      if (pendingRoundId || storedIntent())
        throw new Error('Check the pending round before starting another spin.');
      const intent: Intent = {
        requestId: crypto.randomUUID(),
        mode: request.mode as GameMode,
        baseBetMinor: Math.round(request.bet * 100),
        plinkoOptions: request.plinkoOptions,
        mineCount: request.mineCount,
        spireRisk: request.spireRisk,
        shellBallCount: request.shellBallCount,
        blackjackWagers: request.blackjackWagers,
      };
      sessionStorage.setItem(pendingKey, JSON.stringify(intent));
      return observe(await submit(intent));
    },
    moveMines: async (move: Pick<MoveRequest, 'roundId' | 'version' | 'action'>) =>
      observe((await api.moveMines({ move }, options)).round),
    moveCards: async (move: Pick<CardMove, 'roundId' | 'version' | 'action'>) =>
      observe((await api.moveCards({ move }, options)).round),
    moveShell: async (request: { roundId: string; cup: number }) =>
      observe((await api.moveShell(request, options)).round),
    resume: async () => {
      let round: Round | undefined;
      if (pendingRoundId) {
        round = (await api.getRound({ roundId: pendingRoundId }, options)).round;
      } else {
        const intent = storedIntent();
        if (!intent) throw new Error('There is no pending round to check.');
        round = await submit(intent);
      }
      const { session: current } = await api.getSession({}, options);
      if (!current) throw new Error('Could not verify the current wallet balance.');
      return { round: observe(round), balanceMinor: current.balanceMinor };
    },
    history: (beforeRoundId: string, signal?: AbortSignal) =>
      api.listRounds({ beforeRoundId }, { ...options, signal }),
    getRound: (roundId: string, signal?: AbortSignal) =>
      api.getRound({ roundId }, { ...options, signal }),
  };
}

export async function openSandbox(): Promise<SandboxAccount | null> {
  const url = new URL(window.location.href);
  const demoRequested = url.searchParams.get('demo') === '1';
  const launch = new URLSearchParams(url.hash.slice(1)).get('launch');
  if (launch !== null) {
    sessionStorage.removeItem(sessionKey);
    sessionStorage.removeItem(pendingKey);
    const api = createClient(PlayerService, gameTransport());
    try {
      const { sessionToken, session } = await api.redeemLaunch(
        { launchToken: launch },
        { timeoutMs: 10_000 },
      );
      if (!sessionToken || !session?.offer)
        throw new Error('The launch did not return a valid session.');
      sessionStorage.setItem(sessionKey, sessionToken);
      return account(sessionToken, { ...session, offer: session.offer });
    } finally {
      if (demoRequested) url.searchParams.delete('demo');
      window.history.replaceState(window.history.state, '', url.pathname + url.search);
    }
  }

  const saved = demoRequested ? null : sessionStorage.getItem(sessionKey);
  if (!saved) {
    const response = await fetch(`${rpcBaseURL().replace(/\/$/, '')}/healthz`, {
      signal: AbortSignal.timeout(1500),
    })
      .then((response) =>
        response.ok ? (response.json() as Promise<{ mode?: string; demo?: boolean }>) : null,
      )
      .catch(() => null);
    if (response?.mode === 'sandbox' && response.demo !== true)
      throw new Error(
        demoRequested
          ? 'Demo play is unavailable.'
          : 'Open a sandbox launch link from your operator to play.',
      );
    return null;
  }

  const api = createClient(PlayerService, gameTransport());
  try {
    const { session } = await api.getSession(
      {},
      { headers: { Authorization: `Bearer ${saved}` }, timeoutMs: 10_000 },
    );
    if (!session?.offer) throw new Error('The sandbox session is incomplete.');
    return account(saved, { ...session, offer: session.offer });
  } catch (error) {
    if (error instanceof ConnectError && error.code === Code.Unimplemented) {
      sessionStorage.removeItem(sessionKey);
      sessionStorage.removeItem(pendingKey);
      return null;
    }
    if (error instanceof ConnectError && error.code === Code.Unauthenticated) {
      sessionStorage.removeItem(sessionKey);
      sessionStorage.removeItem(pendingKey);
      throw new Error('Your sandbox session expired. Open a new launch link.', { cause: error });
    }
    throw error;
  }
}
