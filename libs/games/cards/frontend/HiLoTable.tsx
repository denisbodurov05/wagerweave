import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { Action, type Card, type HiLo, type Snapshot } from '@wagerweave/contracts/cards';
import { BetSpot, type TableChip } from './BettingChips';
import { money } from './money';
import { PlayingCard } from './PlayingCard';

export function HiLoTable({
  round,
  chips,
  stakes,
  onLand,
}: {
  round?: Snapshot;
  chips: readonly TableChip[];
  stakes: readonly number[];
  onLand: (id: number) => void;
}) {
  const cards = round?.cards ?? [];
  const previous = cards.at(-2);
  const current = cards.at(-1);
  const streak = round?.hilo?.streak;
  const roundKey = round?.roundId ?? 'empty';

  return (
    <div className="hilo-stage">
      {cards.length > 0 && (
        <section className="hilo-history" aria-label="Round cards">
          <span>Round cards</span>
          <ol>
            {cards.map((card, index) => (
              <li key={index} aria-current={index === cards.length - 1 ? 'true' : undefined}>
                <PlayingCard card={card} />
              </li>
            ))}
          </ol>
        </section>
      )}
      <div className="hilo-track" aria-label="HiLo cards">
        <div className="hilo-side-card">
          <PlayingCard key={roundKey} card={previous} ghost={!previous} />
        </div>
        <div className="hilo-main-card">
          <PlayingCard key={`${roundKey}-${cards.length}`} card={current} ghost={!current} />
        </div>
        <div className="hilo-side-card hilo-next-card">
          <PlayingCard ghost />
        </div>
      </div>
      <div className="hilo-round-details">
        <BetSpot chips={chips} stakes={stakes} onLand={onLand} />
        {streak !== undefined && (
          <div className="hilo-streak" aria-label={`${streak} of 5 correct picks`}>
            {Array.from({ length: 5 }, (_, step) => (
              <span key={step} data-filled={step < streak} />
            ))}
            <strong>{streak} / 5 correct</strong>
          </div>
        )}
      </div>
    </div>
  );
}

function CashOutButton({
  amount,
  from,
  disabled,
  onClick,
}: {
  amount: bigint;
  from?: bigint;
  disabled: boolean;
  onClick: () => void;
}) {
  const [shown, setShown] = useState(from ?? amount);

  useEffect(() => {
    if (from === undefined) return;
    const first = from;
    const increase = Number(amount - first);
    const start = performance.now();
    let frame: number;
    function count(now: number) {
      const progress = Math.min(1, (now - start) / 650);
      if (progress === 1) {
        setShown(amount);
        return;
      }
      const eased = 1 - (1 - progress) ** 3;
      setShown(first + BigInt(Math.floor(increase * eased)));
      frame = requestAnimationFrame(count);
    }
    frame = requestAnimationFrame(count);
    return () => cancelAnimationFrame(frame);
  }, [amount, from]);

  return (
    <button
      className="card-action card-action-cash"
      type="button"
      aria-label={amount > 0n ? `Cash out ${money(amount)}` : 'Cash out'}
      disabled={disabled || amount === 0n}
      onClick={onClick}
    >
      <span>
        Cash out
        {amount > 0n && (
          <small aria-hidden="true" data-earned={from !== undefined || undefined}>
            {money(shown)}
          </small>
        )}
      </span>
    </button>
  );
}

export function HiLoActions({
  ladder,
  current,
  cashOutFrom,
  disabled,
  onMove,
}: {
  ladder: HiLo;
  current: Card;
  cashOutFrom?: bigint;
  disabled: boolean;
  onMove: (action: Action) => void;
}) {
  const picks = [
    {
      action: Action.HIGHER,
      label: 'Higher',
      icon: ArrowUp,
      ranks: 13 - current.rank,
      payout: ladder.higherPayoutMinor,
    },
    {
      action: Action.LOWER,
      label: 'Lower',
      icon: ArrowDown,
      ranks: current.rank - 1,
      payout: ladder.lowerPayoutMinor,
    },
  ];

  return (
    <div className="card-action-row card-action-hilo">
      {picks.map(({ action, label, icon: Icon, ranks, payout }) => (
        <button
          key={action}
          className={`card-action hilo-${label.toLowerCase()}`}
          type="button"
          disabled={disabled || payout === 0n}
          onClick={() => onMove(action)}
        >
          <Icon size={18} aria-hidden="true" />
          <span>
            {label}
            {payout > 0n && (
              <small>
                {money(payout)} · {((ranks * 100) / 13).toFixed(1)}%
              </small>
            )}
          </span>
        </button>
      ))}
      <CashOutButton
        key={ladder.cashOutMinor.toString()}
        amount={ladder.cashOutMinor}
        from={cashOutFrom}
        disabled={disabled}
        onClick={() => onMove(Action.CASH_OUT)}
      />
    </div>
  );
}
