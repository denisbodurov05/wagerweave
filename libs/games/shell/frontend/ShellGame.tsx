import { History, Info, Maximize, Minimize, Minus, Plus } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { SandboxAccount } from '@wagerweave/client-common/sandbox';
import { GameStartup } from '@wagerweave/client-common/loading/startup';
import { ShellHistory, ShellRules } from './components/ShellDialogs';
import { ShellTable } from './components/ShellTable';
import type { ShellTableHandle } from './components/ShellTable';
import { useShellRound } from './hooks/useShellRound';
import { money, winningPayout } from './model/demo-ledger';
import { ballCounts, slotNames, slots } from './model/round';
import './styles/shell.css';

const stagePrompts = {
  ready: 'Ready to shuffle',
  shuffling: 'Shuffling cups',
  pick: 'Choose a cup',
  reveal: 'Revealing the cups',
  check: 'Check pending round',
  checking: 'Checking the round…',
};

const shuffleLabels = {
  ready: 'Shuffle cups',
  shuffling: 'Shuffling…',
  pick: 'Choose a cup',
  reveal: 'Revealing…',
  result: 'Shuffle cups',
  check: 'Check pending round',
  checking: 'Checking…',
};

export function ShellGame({ sandbox }: { sandbox: SandboxAccount | null }) {
  const game = useRef<HTMLElement>(null);
  const table = useRef<ShellTableHandle>(null);
  const middleCup = useRef<HTMLButtonElement>(null);
  const historyDialog = useRef<HTMLDialogElement>(null);
  const rulesDialog = useRef<HTMLDialogElement>(null);
  const [ready, setReady] = useState(false);
  const onTableReady = useCallback(() => setReady(true), []);
  const [expanded, setExpanded] = useState(false);
  const round = useShellRound((frame) => table.current?.draw(frame), sandbox);
  const { phase, selection } = round;
  const payout = selection?.payoutMinor ?? 0;
  const fullscreenSupported = document.fullscreenEnabled;

  useEffect(() => {
    document.title = 'Shell | Wagerweave';
    const syncFullscreen = () => setExpanded(document.fullscreenElement === game.current);
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  useEffect(() => {
    if (phase === 'pick' && !game.current?.querySelector('dialog[open]')) {
      middleCup.current?.focus({ preventScroll: true });
    }
  }, [phase]);

  async function toggleFullscreen() {
    const surface = game.current;
    if (!surface) return;
    const change =
      document.fullscreenElement === surface
        ? document.exitFullscreen()
        : surface.requestFullscreen();
    await change.catch(() => undefined);
  }

  function chooseWithKeyboard(event: KeyboardEvent<HTMLElement>) {
    if (
      phase !== 'pick' ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.currentTarget.querySelector('dialog[open]')
    )
      return;
    const slot = slots.find((position) => String(position + 1) === event.key);
    if (slot === undefined) return;
    event.preventDefault();
    void round.pick(slot);
  }

  const status =
    phase === 'result' ? (payout ? 'You found a ball' : 'Empty cup') : stagePrompts[phase];

  return (
    <GameStartup ready={ready}>
      <main
        className="shell-game"
        aria-label="Shell"
        data-game="shell"
        data-sandbox={sandbox ? true : undefined}
        ref={game}
        onKeyDown={chooseWithKeyboard}
      >
        <div className="shell-layout">
          <section className="shell-stage" aria-label="Shell table" data-phase={phase}>
            <ShellTable ref={table} opening={round.opening} onReady={onTableReady} />
            <div className="shell-choices" role="group" aria-label="Pick a cup">
              {slots.map((slot) => (
                <button
                  key={slot}
                  type="button"
                  ref={slot === 1 ? middleCup : undefined}
                  aria-label={`Choose the ${slotNames[slot]} cup`}
                  aria-keyshortcuts={String(slot + 1)}
                  disabled={phase !== 'pick'}
                  data-picked={selection?.picked === slot}
                  onClick={() => void round.pick(slot)}
                >
                  <span aria-hidden="true">{slot + 1}</span>
                </button>
              ))}
            </div>
            <div className="shell-status" role="status">
              <span>{status}</span>
              {payout > 0 && <strong>+{money(payout)}</strong>}
            </div>
          </section>

          <div className="shell-menu">
            <section className="shell-controls" aria-label="Bet controls">
              <div className="shell-form">
                <div className="shell-stepper" role="group" aria-label="Bet amount">
                  <button
                    type="button"
                    className="shell-button"
                    aria-label="Decrease bet"
                    disabled={!round.canDecrease}
                    onClick={round.decreaseBet}
                  >
                    <Minus size={17} aria-hidden="true" />
                  </button>
                  <div className="shell-bet-value">
                    <span aria-hidden="true">Bet</span>
                    <output>{money(round.betMinor)}</output>
                  </div>
                  <button
                    type="button"
                    className="shell-button"
                    aria-label="Increase bet"
                    disabled={!round.canIncrease}
                    onClick={round.increaseBet}
                  >
                    <Plus size={17} aria-hidden="true" />
                  </button>
                </div>
                <div className="shell-ball-mode" role="group" aria-label="Ball count">
                  {ballCounts.map((count) => (
                    <button
                      key={count}
                      type="button"
                      className="shell-button"
                      aria-pressed={count === round.ballCount}
                      disabled={!round.idle}
                      onClick={() => round.chooseBallCount(count)}
                    >
                      <span
                        className={count === 1 ? 'shell-ball' : 'shell-double-ball'}
                        aria-hidden="true"
                      />
                      {count === 1 ? '1 ball' : '2 balls'}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="shell-button shell-play"
                  disabled={!round.canShuffle && phase !== 'check'}
                  onClick={() => void (phase === 'check' ? round.checkRound() : round.shuffle())}
                >
                  {round.idle && round.refillNeeded ? 'Refill demo credits' : shuffleLabels[phase]}
                </button>
                <p className="shell-quote">
                  <strong>{money(winningPayout(round.betMinor, round.ballCount))}</strong> on a hit
                </p>
                {round.notice && (
                  <p className="shell-notice" role="status">
                    {round.notice}
                  </p>
                )}
              </div>
              <footer className="shell-footer">
                <dl className="shell-account">
                  <div>
                    <dt>Balance</dt>
                    <dd>{money(round.balanceMinor)}</dd>
                  </div>
                  <div>
                    <dt>Last payout</dt>
                    <dd className="shell-last-payout">
                      {money(round.history[0]?.payoutMinor ?? 0)}
                    </dd>
                  </div>
                </dl>
              </footer>
            </section>

            <nav className="shell-tools" aria-label="Game tools">
              <button
                type="button"
                className="shell-button"
                aria-label="Open round history"
                onClick={() => {
                  historyDialog.current?.showModal();
                  void round.refreshHistory();
                }}
              >
                <History size={22} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="shell-button"
                aria-label="Open rules"
                onClick={() => rulesDialog.current?.showModal()}
              >
                <Info size={22} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="shell-button"
                aria-label={expanded ? 'Exit fullscreen' : 'Expand fullscreen'}
                disabled={!fullscreenSupported}
                onClick={() => void toggleFullscreen()}
              >
                {expanded ? (
                  <Minimize size={22} aria-hidden="true" />
                ) : (
                  <Maximize size={22} aria-hidden="true" />
                )}
              </button>
            </nav>
          </div>
        </div>

        <ShellHistory
          dialogRef={historyDialog}
          rounds={round.history}
          status={round.historyStatus}
        />
        <ShellRules dialogRef={rulesDialog} />
      </main>
    </GameStartup>
  );
}
