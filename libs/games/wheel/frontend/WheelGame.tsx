import { createClient } from '@connectrpc/connect';
import { GameMode } from '@wagerweave/contracts';
import { RoundStatus } from '@wagerweave/contracts/rgs';
import { WheelService, type Outcome, type Paytable } from '@wagerweave/contracts/wheel';
import { gameTransport } from '@wagerweave/client-common/rpc';
import { dollars, type SandboxAccount } from '@wagerweave/client-common/sandbox';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ConstellationMark } from './components/ConstellationMark';
import { StarWheelLogo } from './components/StarWheelLogo';
import { WheelFace } from './components/WheelFace';
import {
  constellationFor,
  formatMultiplier,
  nextRotation,
  parseBetAmount,
  payoutGroups,
  payoutMultipliers,
  validOutcome,
  validPaytable,
} from './model/wheel';
import './styles/wheel.css';

const demoBalance = 1_000_000n;
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

function money(amount: bigint) {
  return currency.format(dollars(amount));
}

type Motion = {
  outcome: Outcome;
  rotation: number;
  duration: number;
  balanceAfter?: bigint;
};

export function WheelGame({ sandbox }: { sandbox: SandboxAccount | null }) {
  const [demoPaytable, setDemoPaytable] = useState<Paytable>();
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [betDraft, setBetDraft] = useState<string>();
  const [balance, setBalance] = useState(sandbox?.session.balanceMinor ?? demoBalance);
  const [requesting, setRequesting] = useState(false);
  const [message, setMessage] = useState('');
  const [motion, setMotion] = useState<Motion>();
  const [rotation, setRotation] = useState(0);
  const [result, setResult] = useState<Outcome>();
  const [recent, setRecent] = useState<Outcome[]>([]);

  const config = sandbox ? sandbox.session.offer.wheelPaytable : demoPaytable;
  const paytable = validPaytable(config) ? config : undefined;
  const multipliers = useMemo(() => (paytable ? payoutMultipliers(paytable) : []), [paytable]);
  const stakes = sandbox
    ? sandbox.session.offer.wagers
        .filter(
          (wager) =>
            wager.mode === GameMode.NORMAL &&
            wager.baseBetMinor === wager.wagerMinor &&
            paytable?.stakesMinor.includes(wager.baseBetMinor),
        )
        .map((wager) => wager.baseBetMinor)
    : (paytable?.stakesMinor ?? []);
  const defaultStake = stakes.includes(100n) ? 100n : stakes.at(0);
  const betText = betDraft ?? (defaultStake === undefined ? '' : dollars(defaultStake).toFixed(2));
  const enteredStake = parseBetAmount(betText);
  const stake = stakes.find((amount) => amount === enteredStake);
  const pending = sandbox?.hasPending() ?? false;
  const busy = requesting || !!motion;
  const affordableStakes = stakes.filter((amount) => amount <= balance);
  const previousStake = affordableStakes.findLast((amount) => amount < (enteredStake ?? 0n));
  const nextStake = affordableStakes.find((amount) => amount > (enteredStake ?? 0n));
  const betInvalid = !pending && stakes.length > 0 && stake === undefined;
  const overBalance = !pending && stake !== undefined && stake > balance;
  const canSpin = !!paytable && (pending || (stake !== undefined && stake <= balance));

  useEffect(() => {
    document.title = 'Star Wheel | WagerWeave';
  }, []);

  useEffect(() => {
    if (sandbox) return;
    const request = new AbortController();
    void createClient(WheelService, gameTransport())
      .getPaytable({}, { timeoutMs: 8_000, signal: request.signal })
      .then(({ paytable }) => {
        if (request.signal.aborted) return;
        if (!validPaytable(paytable)) throw new Error('Invalid Star Wheel paytable');
        setDemoPaytable(paytable);
      })
      .catch(() => {
        if (!request.signal.aborted) setLoadError(true);
      });
    return () => request.abort();
  }, [sandbox, loadAttempt]);

  useEffect(() => {
    if (!motion) return;
    const timer = window.setTimeout(
      () => {
        const { outcome, balanceAfter } = motion;
        if (balanceAfter !== undefined) {
          setBalance(balanceAfter);
          setRecent((previous) =>
            [outcome, ...previous.filter((entry) => entry.roundId !== outcome.roundId)].slice(0, 5),
          );
        }
        setResult(outcome);
        setMotion(undefined);
      },
      motion.duration ? motion.duration + 50 : 0,
    );
    return () => window.clearTimeout(timer);
  }, [motion]);

  function animate(outcome: Outcome, balanceAfter?: bigint) {
    const end = nextRotation(rotation, outcome.sectorIndex, multipliers.length);
    const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 3100;
    setResult(undefined);
    setRotation(end);
    setMotion({ outcome, rotation: end, duration, balanceAfter });
  }

  function chooseStake(amount: bigint) {
    setBetDraft(dollars(amount).toFixed(2));
  }

  async function spin() {
    if (busy || !canSpin || !paytable) return;
    setMessage('');
    setRequesting(true);
    try {
      if (sandbox) {
        if (!pending && stake === undefined) return;
        const { round, balanceMinor } = pending
          ? await sandbox.resume()
          : {
              round: await sandbox.spin({ mode: GameMode.NORMAL, bet: dollars(stake!) }),
              balanceMinor: undefined,
            };
        const latestBalance = balanceMinor ?? round.balanceAfterMinor;
        const status = round.summary?.status;
        const outcome = round.wheelPlayback;
        if (status !== RoundStatus.SETTLED) {
          if (latestBalance !== undefined) setBalance(latestBalance);
          setMessage(
            status === RoundStatus.PENDING
              ? 'Your spin is pending. Check its status to continue.'
              : status === RoundStatus.VOIDED
                ? 'Spin voided. Your stake was returned.'
                : 'The spin could not be accepted.',
          );
          return;
        }
        if (
          !round.summary ||
          round.balanceAfterMinor === undefined ||
          !validOutcome(outcome, paytable, round.summary.baseBetMinor) ||
          outcome.roundId !== round.summary.id ||
          outcome.payoutMinor !== round.summary.payoutMinor
        ) {
          throw new Error('Could not verify the settled spin.');
        }
        animate(outcome, latestBalance);
      } else if (stake !== undefined) {
        const { outcome } = await createClient(WheelService, gameTransport()).spin(
          { betMinor: stake, mathFingerprint: paytable.mathFingerprint },
          { timeoutMs: 8_000 },
        );
        if (!validOutcome(outcome, paytable, stake))
          throw new Error('Could not verify the Star Wheel result.');
        setBalance(balance - stake);
        animate(outcome, balance - stake + outcome.payoutMinor);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The spin could not be completed.');
    } finally {
      setRequesting(false);
    }
  }

  const multiplier = result && multipliers[result.sectorIndex];
  const odds = payoutGroups(multipliers);
  const unavailable = !!sandbox && stakes.length === 0;
  const profitable = multiplier !== undefined && multiplier > 100;
  const resultLabel =
    multiplier === 0
      ? 'No payout'
      : multiplier === 100
        ? 'Stake returned'
        : profitable
          ? 'Payout'
          : 'Partial return';

  return (
    <main className="wheel-game">
      <div className="wheel-layout">
        <header className="wheel-title">
          <h1>
            <StarWheelLogo eager />
          </h1>
        </header>
        <div className="wheel-stage" data-winning={profitable}>
          {paytable ? (
            <WheelFace
              multipliersHundredths={multipliers}
              rotation={motion?.rotation ?? rotation}
              duration={motion?.duration}
              selected={result?.sectorIndex}
            />
          ) : (
            <div className="wheel-placeholder" role="status">
              {loadError || sandbox ? 'Star Wheel is unavailable.' : 'Loading Star Wheel…'}
              {loadError && (
                <button
                  type="button"
                  className="wheel-button"
                  onClick={() => {
                    setLoadError(false);
                    setLoadAttempt((attempt) => attempt + 1);
                  }}
                >
                  Retry
                </button>
              )}
            </div>
          )}
        </div>
        <section className="wheel-controls" aria-label="Wheel controls">
          <div className="wheel-result" role="status">
            {result && multiplier !== undefined ? (
              <div className="wheel-result-value" key={result.roundId} data-profit={profitable}>
                <div className="wheel-result-sector">
                  <ConstellationMark payout={multiplier} badge />
                  <div>
                    <strong>{constellationFor(multiplier).name}</strong>
                    <small>{formatMultiplier(multiplier)}</small>
                  </div>
                </div>
                <div className="wheel-result-amount">
                  <span>{resultLabel}</span>
                  <b>{money(result.payoutMinor)}</b>
                </div>
              </div>
            ) : (
              <span>{busy ? 'Spinning…' : 'Choose a bet to spin'}</span>
            )}
          </div>
          <form
            className="wheel-bet-form"
            onSubmit={(event) => {
              event.preventDefault();
              void spin();
            }}
          >
            <fieldset className="wheel-stakes" disabled={busy || pending || stakes.length === 0}>
              <label htmlFor="wheel-bet-amount">Bet amount</label>
              <div className="wheel-stake-row">
                <div className="wheel-bet-field">
                  <span aria-hidden="true">$</span>
                  <input
                    id="wheel-bet-amount"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    maxLength={16}
                    value={betText}
                    aria-invalid={betInvalid || overBalance}
                    aria-describedby={betInvalid || overBalance ? 'wheel-bet-error' : undefined}
                    onChange={(event) => setBetDraft(event.currentTarget.value)}
                    onBlur={() => {
                      if (stake !== undefined) chooseStake(stake);
                    }}
                  />
                </div>
                <button
                  type="button"
                  className="wheel-button wheel-stake-step"
                  aria-label="Decrease bet"
                  disabled={previousStake === undefined}
                  onClick={() => {
                    if (previousStake !== undefined) chooseStake(previousStake);
                  }}
                >
                  <Minus size={17} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="wheel-button wheel-stake-step"
                  aria-label="Increase bet"
                  disabled={nextStake === undefined}
                  onClick={() => {
                    if (nextStake !== undefined) chooseStake(nextStake);
                  }}
                >
                  <Plus size={17} aria-hidden="true" />
                </button>
              </div>
              {(betInvalid || overBalance) && (
                <p id="wheel-bet-error" className="wheel-notice">
                  {betInvalid
                    ? `Allowed bets ${stakes.map(money).join(' · ')}`
                    : 'Choose a bet within your balance.'}
                </p>
              )}
            </fieldset>
            <button type="submit" className="wheel-button wheel-spin" disabled={busy || !canSpin}>
              {busy ? 'Spinning…' : pending ? 'Check pending spin' : 'Spin'}
            </button>
          </form>
          {(message || unavailable) && (
            <p className="wheel-notice" role="status">
              {message || 'No stakes are available for this offer.'}
            </p>
          )}
          {odds.length > 0 && (
            <div className="wheel-odds">
              <h2>Payout odds</h2>
              <ul aria-label="Payout odds by constellation">
                {odds.map(([payout, count]) => (
                  <li key={payout}>
                    <ConstellationMark payout={payout} badge />
                    <div className="wheel-odds-tier">
                      <strong>{constellationFor(payout).name}</strong>
                      <small>
                        {formatMultiplier(payout)} · {(100 * count) / multipliers.length}%
                      </small>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {recent.length > 0 && (
            <div className="wheel-history">
              <h2>
                <RotateCcw size={14} aria-hidden="true" /> Recent spins
              </h2>
              <ul>
                {recent.map((outcome, index) => {
                  const payout = multipliers[outcome.sectorIndex];
                  const name = constellationFor(payout).name;
                  return (
                    <li key={outcome.roundId}>
                      <button
                        type="button"
                        className="wheel-button wheel-history-spin"
                        aria-label={`Replay spin ${index + 1}, ${name}, ${formatMultiplier(payout)}, ${money(outcome.payoutMinor)}`}
                        title={`Replay ${name}`}
                        disabled={busy || pending}
                        onClick={() => {
                          setMessage('');
                          animate(outcome);
                        }}
                      >
                        <ConstellationMark payout={payout} badge />
                        {formatMultiplier(payout)}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          <footer className="wheel-footer">
            <dl className="wheel-balance">
              <dt>Balance</dt>
              <dd>{money(balance)}</dd>
            </dl>
          </footer>
        </section>
      </div>
    </main>
  );
}
