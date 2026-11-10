import { useRef, useState, type KeyboardEvent } from 'react';
import { Play, Repeat2, SlidersHorizontal } from 'lucide-react';
import { dollars } from '@wagerweave/frontend-runtime/sandbox';
import type { PlinkoRoundControls } from '../hooks/usePlinkoRounds';
import { display } from '../model/rounds';
import { PlinkoAutoFields } from './PlinkoAutoFields';
import { PlinkoBetFields, risks } from './PlinkoBetFields';
import { PlinkoDialog } from './dialogs/PlinkoDialog';

type Tab = 'manual' | 'auto';

const tabs = [
  { id: 'manual', label: 'Manual', Icon: Play },
  { id: 'auto', label: 'Auto Bet', Icon: Repeat2 },
] as const;

const mobileCurrency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export function PlinkoControls({
  mobile,
  authenticated,
  controls,
}: {
  mobile: boolean;
  authenticated: boolean;
  controls: PlinkoRoundControls;
}) {
  const configuration = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<Tab>('manual');
  const {
    auto,
    autoActive,
    autoSettings,
    balance,
    betValid,
    canDrop,
    canStartAuto,
    canRecover,
    configurable,
    drop,
    dropping,
    error,
    lastPayout,
    locked,
    pending,
    selection,
    startAuto,
    stopAuto,
    wager,
  } = controls;
  const displaySummary = mobile
    ? (amount: bigint) => mobileCurrency.format(dollars(amount))
    : display;

  function switchTab(event: KeyboardEvent<HTMLDivElement>) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next =
      event.key === 'Home'
        ? 'manual'
        : event.key === 'End'
          ? 'auto'
          : tab === 'manual'
            ? 'auto'
            : 'manual';
    setTab(next);
    event.currentTarget.querySelector<HTMLButtonElement>(`#plinko-tab-${next}`)?.focus();
  }

  const riskLabel = risks.find(({ value }) => value === selection.risk)?.label;
  const configurationSummary = !betValid
    ? 'Check bet amount'
    : tab === 'auto' && !autoSettings
      ? 'Check Auto Bet settings'
      : [
          display(wager),
          configurable && riskLabel,
          configurable && `${selection.rows} lines`,
          configurable && `${selection.balls} ${selection.balls === 1 ? 'ball' : 'balls'}`,
          tab === 'auto' && `${autoSettings?.remaining} rounds`,
        ]
          .filter(Boolean)
          .join(' · ');

  const betFields = <PlinkoBetFields {...controls} />;
  const autoOptions = <PlinkoAutoFields {...controls} />;

  return (
    <div className="plinko-controls">
      <div className="plinko-tabs" role="tablist" aria-label="Bet mode" onKeyDown={switchTab}>
        {tabs.map(({ id, label, Icon }) => (
          <button
            key={id}
            id={`plinko-tab-${id}`}
            type="button"
            role="tab"
            aria-selected={tab === id}
            aria-controls={`plinko-panel-${id}`}
            tabIndex={tab === id ? 0 : -1}
            onClick={() => setTab(id)}
          >
            <Icon aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>
      {mobile ? (
        <>
          <button
            type="button"
            className="plinko-config-trigger"
            aria-haspopup="dialog"
            disabled={locked}
            onClick={() => configuration.current?.showModal()}
          >
            <span>
              Configure
              <small>{configurationSummary}</small>
            </span>
            <SlidersHorizontal aria-hidden="true" />
          </button>
          <PlinkoDialog
            dialogRef={configuration}
            title={tab === 'auto' ? 'Auto Bet configuration' : 'Bet configuration'}
            className="plinko-config-dialog"
          >
            <form
              className="plinko-config-form"
              onSubmit={(event) => {
                event.preventDefault();
                configuration.current?.close();
              }}
            >
              {betFields}
              {tab === 'auto' && autoOptions}
              <button className="plinko-drop" type="submit" disabled={!betValid}>
                Done
              </button>
            </form>
          </PlinkoDialog>
        </>
      ) : (
        betFields
      )}
      <div
        className="plinko-panel"
        id="plinko-panel-manual"
        role="tabpanel"
        aria-labelledby="plinko-tab-manual"
        hidden={tab !== 'manual'}
      >
        {!pending && !autoActive && (
          <button
            className="plinko-drop"
            type="button"
            disabled={!canDrop}
            onClick={() => void drop()}
          >
            {dropping
              ? 'Dropping…'
              : selection.balls === 1
                ? 'Drop ball'
                : `Drop ${selection.balls} balls`}
          </button>
        )}
      </div>
      <form
        className="plinko-panel"
        id="plinko-panel-auto"
        role="tabpanel"
        aria-labelledby="plinko-tab-auto"
        hidden={tab !== 'auto'}
        onSubmit={(event) => {
          event.preventDefault();
          startAuto();
        }}
      >
        {!mobile && autoOptions}
        {!autoActive && !pending && (
          <button
            className="plinko-drop"
            type="submit"
            disabled={!canStartAuto || (mobile && !autoSettings)}
          >
            Start Auto Bet
          </button>
        )}
      </form>
      {autoActive && (
        <>
          <button
            className="plinko-drop"
            type="button"
            onClick={() => stopAuto('Auto Bet stopped.')}
          >
            Stop Auto Bet
          </button>
          <p role="status" className="plinko-auto-status">
            {auto?.remaining} rounds left
          </p>
        </>
      )}
      {!autoActive && auto?.status && (
        <p role="status" className="plinko-auto-status">
          {auto.status}
        </p>
      )}
      {pending && (
        <button
          className="plinko-drop"
          type="button"
          disabled={!canRecover}
          onClick={() => void drop(true)}
        >
          Check pending round
        </button>
      )}
      {error && (
        <p role="alert" className="plinko-error">
          {error}
        </p>
      )}
      <footer className="plinko-menu-footer">
        <dl className="plinko-summary">
          <div>
            <dt>Credits</dt>
            <dd aria-label={authenticated ? 'Sandbox credits' : 'Demo credits'}>
              {displaySummary(balance)}
            </dd>
          </div>
          <div>
            <dt>Bet</dt>
            <dd>{betValid ? displaySummary(wager) : '—'}</dd>
          </div>
          <div className="plinko-win">
            <dt>Win</dt>
            <dd role="status">{displaySummary(lastPayout)}</dd>
          </div>
        </dl>
      </footer>
    </div>
  );
}
