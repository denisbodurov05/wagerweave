import { useId, useRef } from 'react';
import { Repeat2, SlidersHorizontal, Square, X } from 'lucide-react';
import { Status } from '@wagerweave/contracts/mines';
import { BetModeTabs } from '@wagerweave/client-common/reveal/components/BetModeTabs';
import {
  RoundPayouts,
  WalletReadouts,
} from '@wagerweave/client-common/reveal/components/RoundReadouts';
import type { useMinesGame } from '../hooks/useMinesGame';
import { MinesBetFields } from './MinesBetFields';
import { MinesAutoFields } from './MinesAutoFields';

export function MinesControls({
  controller,
  unlock,
}: {
  controller: ReturnType<typeof useMinesGame>;
  unlock: () => void;
}) {
  const { game, auto, tab, setTab, stake, validStake, canStart, locked, confirmedCashout, fields } =
    controller;
  const { round, animatedTiles, balance, busy, needsCheck } = game;
  const active = round?.status === Status.ACTIVE;
  const tabId = useId();
  const configuration = useRef<HTMLDialogElement>(null);
  const configurationTitle = useId();
  const status = auto.active
    ? auto.run?.stopping
      ? 'Finishing current round…'
      : `${auto.run?.remaining} rounds left · ${auto.run?.picks} safe picks`
    : tab === 'auto'
      ? auto.run?.status
      : '';
  return (
    <>
      <aside className="mines-panel spire-panel" aria-label="Bet controls" data-bet-mode={tab}>
        <BetModeTabs id={tabId} mode={tab} setMode={setTab} disabled={locked} />
        <div
          className="spire-bet-panel"
          id={`${tabId}-panel`}
          role="tabpanel"
          aria-labelledby={`${tabId}-${tab}`}
        >
          <div className="spire-desktop-config">
            <MinesBetFields {...fields} />
          </div>
          <button
            type="button"
            className="spire-config-trigger"
            disabled={locked}
            onClick={() => {
              configuration.current?.showModal();
              configuration.current?.scrollTo({ top: 0 });
            }}
          >
            <span>
              {tab === 'auto' ? 'Auto Bet settings' : 'Configure'}
              <small>
                ${(validStake ? stake / 100 : 0).toFixed(2)} · {fields.mines} mines
                {tab === 'auto' &&
                  auto.settings &&
                  ` · ${auto.settings.remaining} rounds · ${auto.settings.picks} safe picks${auto.settings.path ? ' · Custom path' : ''}`}
              </small>
            </span>
            <SlidersHorizontal aria-hidden="true" />
          </button>
          {!validStake && !locked && (
            <small>Choose an available bet from $1 to $10 in $0.10 steps.</small>
          )}
          {tab === 'auto' && !auto.settings && <small>Check your Auto Bet settings.</small>}
          {needsCheck ? (
            <button className="mines-primary" disabled={busy} onClick={game.check}>
              Check round
            </button>
          ) : auto.active ? (
            <button className="mines-primary" disabled={auto.run?.stopping} onClick={auto.stop}>
              <Square aria-hidden="true" />
              {auto.run?.stopping ? 'Finishing round…' : 'Stop after this round'}
            </button>
          ) : active ? (
            <button
              className="mines-primary"
              disabled={busy || !round.picks.length}
              onClick={() => game.move({ case: 'cashOut', value: true })}
            >
              Cashout
            </button>
          ) : (
            <button
              className="mines-primary"
              disabled={!canStart || (tab === 'auto' && !auto.settings)}
              onClick={() => {
                unlock();
                if (tab === 'auto') auto.start();
                else game.start(stake, fields.mines);
              }}
            >
              {tab === 'auto' ? (
                <>
                  Start Auto Bet <Repeat2 aria-hidden="true" />
                </>
              ) : (
                'Bet'
              )}
            </button>
          )}
          {game.error && (
            <p className="mines-error" role="alert">
              {game.error}
            </p>
          )}
          {status && (
            <p className="spire-auto-status" role="status">
              {status}
            </p>
          )}
        </div>
        <RoundPayouts
          round={round}
          next={active ? round.nextPayoutMinor : undefined}
          currentMultiplier={
            round?.betMinor ? Number(round.payoutMinor) / Number(round.betMinor) : 0
          }
          nextMultiplier={
            round?.betMinor ? Number(round.nextPayoutMinor) / Number(round.betMinor) : 0
          }
          confirmedCashout={confirmedCashout}
          animateLoss={
            round?.picks.some(
              (tile) => animatedTiles.includes(tile) && round.mineTiles.includes(tile),
            ) ?? false
          }
        />
      </aside>
      <WalletReadouts
        balance={balance}
        stake={
          auto.active && auto.run
            ? BigInt(auto.run.betMinor)
            : active
              ? round.betMinor
              : validStake
                ? BigInt(stake)
                : undefined
        }
      />
      <dialog
        ref={configuration}
        className="mines-dialog spire-config-dialog"
        aria-labelledby={configurationTitle}
      >
        <header className="mines-dialog-heading">
          <h2 id={configurationTitle}>
            {tab === 'auto' ? 'Auto Bet configuration' : 'Bet configuration'}
          </h2>
          <form method="dialog">
            <button type="submit" aria-label="Close" title="Close">
              <X aria-hidden="true" />
            </button>
          </form>
        </header>
        <form
          className="mines-dialog-body spire-config-fields"
          onSubmit={(event) => {
            event.preventDefault();
            if (validStake && (tab === 'manual' || auto.settings)) configuration.current?.close();
          }}
        >
          <MinesBetFields {...fields} />
          {tab === 'auto' && (
            <MinesAutoFields
              fields={auto.fields}
              setFields={auto.setFields}
              locked={locked}
              mineCount={fields.mines}
            />
          )}
          {!validStake && <small>Choose an available bet from $1 to $10 in $0.10 steps.</small>}
          {tab === 'auto' && !auto.settings && (
            <small>
              Choose 1–100 rounds, 1–{25 - fields.mines} safe picks, and valid limits, percentages
              and path choices.
            </small>
          )}
          <button
            className="mines-primary"
            type="submit"
            disabled={!validStake || (tab === 'auto' && !auto.settings)}
          >
            Done
          </button>
        </form>
      </dialog>
    </>
  );
}
