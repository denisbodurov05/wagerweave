import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@connectrpc/connect';
import { GameMode } from '@wagerweave/contracts';
import { PlinkoService, Risk, type DropResponse } from '@wagerweave/contracts/plinko';
import { RoundStatus } from '@wagerweave/contracts/rgs';
import { gameTransport } from '@wagerweave/client-common/rpc';
import { dollars, type SandboxAccount } from '@wagerweave/client-common/sandbox';
import {
  display,
  paytable,
  readAutoSettings,
  stopAt,
  validBoard,
  validDrop,
  type AutoFields,
  type AutoRun,
  type DemoRound,
  type Flight,
  type Selection,
} from '../model/rounds';

export function usePlinkoRounds({
  sandbox,
  dialogOpen,
  unlock,
  play,
}: {
  sandbox: SandboxAccount | null;
  dialogOpen: boolean;
  unlock: () => void;
  play: (cue: 'drop' | 'land') => void;
}) {
  const [autoFields, setAutoFields] = useState<AutoFields>({ rounds: '10', loss: '', profit: '' });
  const [auto, setAuto] = useState<AutoRun>();
  const [release, setRelease] = useState(sandbox?.session.offer.plinkoBoard);
  const [selection, setSelection] = useState<Selection>({
    rows: sandbox?.session.offer.plinkoBoard?.rows ?? 12,
    risk: Risk.MEDIUM,
    balls: 1,
  });
  const [betText, setBetText] = useState((sandbox?.bets[0] ?? 1).toFixed(2));
  const [balance, setBalance] = useState(sandbox?.session.balanceMinor ?? 1_000_000n);
  const [requesting, setRequesting] = useState(false);
  const [pending, setPending] = useState(sandbox?.hasPending() ?? false);
  const [flight, setFlight] = useState<Flight>();
  const [lastPayout, setLastPayout] = useState(0n);
  const [demoHistory, setDemoHistory] = useState<DemoRound[]>([]);
  const [landed, setLanded] = useState<Record<number, number>>({});
  const [error, setError] = useState<string>();
  const [loadError, setLoadError] = useState<string>();

  const minBet = sandbox ? Math.min(...sandbox.bets) : 1;
  const maxBet = sandbox ? Math.max(...sandbox.bets) : 10;
  const bet = Number(betText);
  const minor = Math.round(bet * 100);
  const onStep =
    /^\d+(?:\.\d{1,2})?$/.test(betText) && bet >= minBet && bet <= maxBet && minor % 10 === 0;
  const betValid = onStep && (!sandbox || sandbox.bets.includes(bet));
  const stake = betValid ? BigInt(minor) : 0n;
  const configurable = !!release?.paytables.length;
  const dropOptions = configurable ? selection : undefined;
  const wager = stake * BigInt(dropOptions?.balls ?? 1);
  const board = release && paytable(release, dropOptions);
  const autoActive = (auto?.remaining ?? 0) > 0;
  const busy = requesting || !!flight;
  const playable = board && validBoard(board);
  const locked = busy || pending || autoActive;
  const lines = [...new Set(release?.paytables.map((table) => table.rows))];
  const maxPayout =
    board && playable && betValid
      ? (stake * BigInt(Math.max(...board.multipliersHundredths)) + 99n) / 100n
      : undefined;
  const enabled = sandbox?.session.offer.enabled !== false;

  const stopAuto = useCallback((status: string) => {
    setAuto((run) => (run?.remaining ? { ...run, remaining: 0, status } : run));
  }, []);

  useEffect(() => {
    if (sandbox) return;
    const abort = new AbortController();
    void createClient(PlinkoService, gameTransport())
      .getBoard({}, { signal: abort.signal, timeoutMs: 5000 })
      .then(setRelease)
      .catch(() => {
        if (!abort.signal.aborted) setLoadError('Plinko is unavailable. Try again shortly.');
      });
    return () => abort.abort();
  }, [sandbox]);

  const onBallsLand = useCallback(
    (buckets: number[]) => {
      play('land');
      setLanded((current) => {
        const updated = { ...current };
        for (const bucket of buckets) updated[bucket] = (updated[bucket] ?? 0) + 1;
        return updated;
      });
    },
    [play],
  );

  function select(patch: Partial<Selection>) {
    setSelection((current) => ({ ...current, ...patch }));
    setLanded({});
  }

  const onLand = useCallback(() => {
    if (!flight) return;
    const { outcome } = flight;
    setBalance(flight.balance);
    setLastPayout(outcome.payoutMinor);
    if (!sandbox) {
      const round = {
        id: outcome.roundId,
        date: new Date(),
        wagerMinor: flight.wager,
        options:
          outcome.balls.length && outcome.board
            ? { rows: outcome.board.rows, risk: outcome.board.risk, balls: outcome.balls.length }
            : undefined,
        payoutMinor: outcome.payoutMinor,
      };
      setDemoHistory((rounds) => [round, ...rounds.slice(0, 19)]);
    }
    setAuto((run) => {
      if (!run?.remaining) return run;
      const status = stopAt(run, flight.balance);
      return { ...run, remaining: status ? 0 : run.remaining - 1, status };
    });
    setFlight(undefined);
  }, [flight, sandbox]);

  const drop = useCallback(
    async (recover = false) => {
      if (requesting || flight || !release || !playable || (!recover && !betValid)) return;
      unlock();
      setRequesting(true);
      setError(undefined);
      let outcome: DropResponse | undefined;
      let nextBalance: bigint;
      let expectedBet = stake;
      let expectedWager = wager;
      let expectedOptions: Selection | undefined = dropOptions;
      try {
        if (sandbox) {
          const { round, balanceMinor } = recover
            ? await sandbox.resume()
            : {
                round: await sandbox.spin({
                  mode: GameMode.NORMAL,
                  bet,
                  plinkoOptions: dropOptions,
                }),
                balanceMinor: undefined,
              };
          const latestBalance = balanceMinor ?? round.balanceAfterMinor;
          const status = round.summary?.status;
          if (status === RoundStatus.PENDING) {
            if (latestBalance !== undefined) setBalance(latestBalance);
            setError('The round is pending. Check its status shortly.');
            stopAuto('Auto Bet stopped while the round settles.');
            return;
          }
          nextBalance = latestBalance ?? balance;
          if (status !== RoundStatus.SETTLED || round.summary?.game !== 'plinko') {
            setBalance(nextBalance);
            stopAuto('Auto Bet stopped.');
            if (status === RoundStatus.REJECTED) setError('Not enough sandbox credits.');
            if (status === RoundStatus.VOIDED)
              setError('The round was voided and the wager was returned.');
            return;
          }
          outcome = round.plinkoPlayback;
          if (recover) {
            expectedBet = round.summary.baseBetMinor;
            expectedOptions = round.summary.plinkoOptions;
            expectedWager = expectedBet * BigInt(expectedOptions?.balls ?? 1);
          }
          if (round.summary.wagerMinor !== expectedWager) {
            setBalance(nextBalance);
            throw new Error('Plinko returned a different wager.');
          }
        } else {
          outcome = await createClient(PlinkoService, gameTransport()).drop(
            { betMinor: stake, options: dropOptions },
            { timeoutMs: 10_000 },
          );
          nextBalance = balance - wager + outcome.payoutMinor;
        }
        if (!outcome || !validDrop(outcome, release, expectedBet, expectedOptions)) {
          if (sandbox) setBalance(nextBalance);
          throw new Error('Could not display the Plinko result.');
        }
        if (recover) {
          setBetText(dollars(expectedBet).toFixed(2));
          setSelection(expectedOptions ?? { rows: release.rows, risk: Risk.MEDIUM, balls: 1 });
        }
        setLanded({});
        play('drop');
        setFlight({ outcome, balance: nextBalance, wager: expectedWager });
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'The drop could not be completed.');
        stopAuto('Auto Bet stopped.');
      } finally {
        setPending(sandbox?.hasPending() ?? false);
        setRequesting(false);
      }
    },
    [
      balance,
      bet,
      betValid,
      dropOptions,
      flight,
      play,
      playable,
      release,
      requesting,
      sandbox,
      stake,
      stopAuto,
      unlock,
      wager,
    ],
  );

  useEffect(() => {
    if (!autoActive || busy || dialogOpen) return;
    const timer = window.setTimeout(() => {
      if (!playable || !enabled || pending || !betValid) {
        stopAuto('Auto Bet stopped.');
      } else if (balance < wager) {
        stopAuto('Auto Bet stopped. Not enough credits for another drop.');
      } else {
        void drop();
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [
    autoActive,
    balance,
    betValid,
    busy,
    dialogOpen,
    drop,
    enabled,
    pending,
    playable,
    stopAuto,
    wager,
  ]);

  const autoSettings = readAutoSettings(autoFields);

  function startAuto() {
    if (autoActive || busy || pending || !playable || !enabled || !betValid || balance < wager)
      return;
    if (!autoSettings) {
      setError('Enter 1–100 rounds and valid stop limits.');
      return;
    }
    setError(undefined);
    unlock();
    setAuto({ ...autoSettings, startBalance: balance });
  }

  const stakeError = betValid
    ? undefined
    : onStep && sandbox
      ? 'Choose a stake supported by this offer.'
      : `Enter ${display(BigInt(Math.round(minBet * 100)))} to ${display(BigInt(Math.round(maxBet * 100)))} in $0.10 steps.`;

  return {
    board,
    playable,
    startupError:
      loadError ?? (release || sandbox ? 'The Plinko board is unavailable.' : undefined),
    outcome: flight?.outcome,
    landed,
    onBallsLand,
    onLand,
    demoHistory,
    controls: {
      minBet,
      maxBet,
      betText,
      setBetText,
      betValid,
      stakeError,
      maxPayout,
      wager,
      configurable,
      lines,
      selection,
      select,
      locked,
      autoFields,
      setAutoFields,
      autoSettings,
      autoActive,
      auto,
      balance,
      lastPayout,
      error,
      pending,
      dropping: !!flight,
      canDrop: !busy && playable && enabled && betValid && (!!sandbox || balance >= wager),
      canStartAuto: !locked && playable && enabled && betValid && balance >= wager,
      canRecover: !busy && playable,
      drop,
      startAuto,
      stopAuto,
    },
  };
}

export type PlinkoRoundControls = ReturnType<typeof usePlinkoRounds>['controls'];
