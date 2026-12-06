import { useEffect, useRef, useState } from 'react';
import { Code, ConnectError, createClient } from '@connectrpc/connect';
import { GameMode } from '@wagerweave/contracts';
import {
  MinesService,
  Status,
  Variant,
  type SpireRisk,
  type MoveRequest,
  type Snapshot,
} from '@wagerweave/contracts/mines';
import { RoundStatus, type Round } from '@wagerweave/contracts/rgs';
import { gameTransport } from '../../rpc';
import type { SandboxAccount } from '../../sandbox';

const demoStartBalance = 1_000_000;

function demoKey(variant: Variant) {
  return variant === Variant.SPIRE ? 'wagerweave.spire.demo' : 'wagerweave.mines.demo';
}

type DemoWager = {
  requestId: string;
  betMinor: number;
  mineCount: number;
  opened: boolean;
  spireRisk?: SpireRisk;
};
type DemoRound = {
  id: string;
  date: number;
  mineCount: number;
  wagerMinor: number;
  payoutMinor: number;
  hit: boolean;
  spireRisk?: SpireRisk;
};
type DemoWallet = { balance: number; wager?: DemoWager; history?: DemoRound[] };

function readDemo(variant: Variant): DemoWallet {
  try {
    const data = JSON.parse(
      sessionStorage.getItem(demoKey(variant)) ?? 'null',
    ) as DemoWallet | null;
    if (data && Number.isSafeInteger(data.balance) && data.balance >= 0) return data;
  } catch {
    // Ignore stale session data.
  }
  return { balance: demoStartBalance };
}

export function readRevealDemoHistory(variant = Variant.CASINO) {
  const history = readDemo(variant).history;
  return Array.isArray(history) ? history : [];
}

function message(error: unknown) {
  return error instanceof ConnectError ? error.rawMessage : 'Could not reach the game. Try again.';
}

export function useRevealRound(
  sandbox: SandboxAccount | null,
  onReveal: (hit: boolean) => void,
  variant = Variant.CASINO,
) {
  const [api] = useState(() =>
    createClient(MinesService, gameTransport(variant === Variant.SPIRE ? '/spire' : '')),
  );
  const [round, setRound] = useState<Snapshot>();
  const [animatedTiles, setAnimatedTiles] = useState<number[]>([]);
  const [balance, setBalance] = useState(
    () => sandbox?.session.balanceMinor ?? BigInt(readDemo(variant).balance),
  );
  const [needsCheck, setNeedsCheck] = useState(
    () => !!(sandbox ? sandbox.hasPending() : readDemo(variant).wager),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const actionPending = useRef(false);

  function saveDemo(wallet: DemoWallet) {
    sessionStorage.setItem(demoKey(variant), JSON.stringify(wallet));
    setBalance(BigInt(wallet.balance));
  }

  function acceptDemo(snapshot: Snapshot | undefined) {
    if (!snapshot) throw new Error('Mines response did not contain a board');
    if (snapshot.variant !== variant) throw new Error('The round belongs to a different game.');
    const wallet = readDemo(variant);
    if (wallet.wager?.requestId === snapshot.roundId) {
      if (snapshot.status === Status.ACTIVE) {
        saveDemo({ ...wallet, wager: { ...wallet.wager, opened: true } });
      } else {
        const entry = {
          id: snapshot.roundId,
          date: Date.now(),
          mineCount: snapshot.mineCount,
          spireRisk: snapshot.spireRisk,
          wagerMinor: wallet.wager.betMinor,
          payoutMinor: Number(snapshot.payoutMinor),
          hit: snapshot.status === Status.BUST,
        };
        const history = Array.isArray(wallet.history) ? wallet.history : [];
        saveDemo({
          balance: wallet.balance + entry.payoutMinor,
          history: [entry, ...history].slice(0, 30),
        });
      }
    }
    setRound(snapshot);
    setNeedsCheck(false);
    return snapshot;
  }

  function acceptSandbox(result: Round, balanceMinor = result.balanceAfterMinor) {
    if (result.summary?.game !== (variant === Variant.SPIRE ? 'spire' : 'mines')) {
      throw new ConnectError(
        'Finish the pending wager in its original game.',
        Code.FailedPrecondition,
      );
    }
    if (balanceMinor !== undefined) setBalance(balanceMinor);
    const status = result.summary?.status;
    if (result.mines) setRound(result.mines);
    if (status === RoundStatus.REJECTED) setError('The wallet declined this wager.');
    if (status === RoundStatus.VOIDED) setError('This wager was returned.');
    setNeedsCheck(status === RoundStatus.PENDING && result.mines?.status !== Status.ACTIVE);
    return result.mines;
  }

  async function run(action: () => Promise<void>, checkOnFailure: boolean) {
    if (actionPending.current) return;
    actionPending.current = true;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (cause) {
      setError(message(cause));
      const invalid =
        cause instanceof ConnectError &&
        (cause.code === Code.InvalidArgument || cause.code === Code.FailedPrecondition);
      if (sandbox) setNeedsCheck(sandbox.hasPending());
      else if (!invalid) setNeedsCheck(checkOnFailure);
    } finally {
      actionPending.current = false;
      setBusy(false);
    }
  }

  function start(betMinor: number, mineCount: number, spireRisk?: SpireRisk) {
    void run(async () => {
      setRound(undefined);
      setAnimatedTiles([]);
      if (sandbox) {
        acceptSandbox(
          await sandbox.spin({ mode: GameMode.NORMAL, bet: betMinor / 100, mineCount, spireRisk }),
        );
        return;
      }
      const wallet = readDemo(variant);
      if (wallet.wager || wallet.balance < betMinor) return;
      const wager = {
        requestId: crypto.randomUUID(),
        betMinor,
        mineCount,
        opened: false,
        spireRisk,
      };
      saveDemo({ ...wallet, balance: wallet.balance - betMinor, wager });
      setNeedsCheck(true);
      acceptDemo((await api.start({ ...wager, betMinor: BigInt(betMinor), variant })).round);
    }, !sandbox);
  }

  function move(action: MoveRequest['action']) {
    if (!round || round.status !== Status.ACTIVE) return;
    void run(async () => {
      const request = { roundId: round.roundId, version: round.version, action };
      const next = sandbox
        ? acceptSandbox(await sandbox.moveMines(request))
        : acceptDemo((await api.move(request)).round);
      if (
        action.case === 'tile' &&
        next?.version === round.version + 1 &&
        next.picks.at(-1) === action.value
      ) {
        setAnimatedTiles((tiles) => [...tiles, action.value]);
        onReveal(next.status === Status.BUST);
      }
    }, true);
  }

  function check() {
    void run(async () => {
      if (sandbox) {
        const { round, balanceMinor } = await sandbox.resume();
        acceptSandbox(round, balanceMinor);
        return;
      }
      const wallet = readDemo(variant);
      const wager = wallet.wager;
      if (!wager) {
        setNeedsCheck(false);
        return;
      }
      try {
        const response = wager.opened
          ? await api.getRound({ roundId: wager.requestId })
          : await api.start({ ...wager, betMinor: BigInt(wager.betMinor), variant });
        acceptDemo(response.round);
      } catch (cause) {
        if (cause instanceof ConnectError && cause.code === Code.NotFound && wager.opened) {
          saveDemo({ balance: wallet.balance + wager.betMinor, history: wallet.history });
          setRound(undefined);
          setNeedsCheck(false);
          setError('The demo round expired. Your demo stake was returned.');
          return;
        }
        throw cause;
      }
    }, true);
  }

  useEffect(() => {
    document.title = `${variant === Variant.SPIRE ? 'Moon Spire' : 'Casino Mines'} | Wagerweave`;
  }, [variant]);

  function clearRound() {
    if (busy || needsCheck || round?.status === Status.ACTIVE) return;
    setRound(undefined);
    setAnimatedTiles([]);
    setError('');
  }

  return { round, animatedTiles, balance, busy, needsCheck, error, start, move, check, clearRound };
}
