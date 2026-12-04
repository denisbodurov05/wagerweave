import {
  useLayoutEffect,
  useMemo,
  useRef,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { Undo2, X } from 'lucide-react';
import { chipStack } from './chipWagers';
import { money } from './money';

export type TableChip = {
  id: number;
  seat?: number;
  amount: number;
  tone: number;
  origin?: { x: number; y: number };
};

function chipValue(amount: number) {
  return amount < 100 ? `${amount}¢` : `$${amount / 100}`;
}

function ChipFlight({
  chip,
  spot,
  onLand,
}: {
  chip: TableChip;
  spot: RefObject<HTMLSpanElement | null>;
  onLand: (id: number) => void;
}) {
  const token = useRef<HTMLSpanElement>(null);
  const { id, origin, tone } = chip;

  useLayoutEffect(() => {
    if (!origin || !spot.current || !token.current) {
      onLand(id);
      return;
    }
    const target = spot.current.getBoundingClientRect();
    const x = target.left + target.width / 2 - origin.x;
    const y = target.top + target.height / 2 - origin.y;
    const animation = token.current.animate(
      [
        { transform: 'translate(-50%, -50%)' },
        {
          transform: `translate(${x * 0.62}px, ${y * 0.62 - 16}px) translate(-50%, -50%) rotate(20deg)`,
          offset: 0.64,
        },
        { transform: `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(0deg) scale(0.82)` },
      ],
      { duration: 260, easing: 'cubic-bezier(.18,.75,.22,1)', fill: 'forwards' },
    );
    void animation.finished.then(
      () => onLand(id),
      () => undefined,
    );
    return () => animation.cancel();
  }, [id, onLand, origin, spot]);

  return createPortal(
    <span
      ref={token}
      aria-hidden="true"
      className="wager-chip wager-chip-flight"
      data-tone={tone}
      style={{ left: origin?.x, top: origin?.y }}
    >
      {chipValue(chip.amount)}
    </span>,
    document.body,
  );
}

export function BetSpot({
  chips,
  stakes,
  selection,
  onLand,
}: {
  chips: readonly TableChip[];
  stakes: readonly number[];
  selection?: { seat: number; selected: boolean; disabled: boolean; onSelect: () => void };
  onLand: (id: number) => void;
}) {
  const spot = useRef<HTMLSpanElement>(null);
  const landed = chips.filter((chip) => !chip.origin);
  const landedTotal = landed.reduce((sum, chip) => sum + chip.amount, 0);
  const compact = useMemo(() => chipStack(landedTotal, stakes), [landedTotal, stakes]);
  const stack = (compact.length ? compact : landed.map((chip) => chip.amount)).slice(-4);
  const total = chips.reduce((sum, chip) => sum + chip.amount, 0);
  const contents = (
    <>
      <span className="card-bet-spot" aria-hidden="true" ref={spot}>
        {stack.length === 0 && <span className="card-bet-mark">{selection ? '+' : '♦'}</span>}
        {stack.map((amount, index) => (
          <span
            className="wager-chip wager-chip-stacked"
            key={`${amount}-${index}`}
            data-tone={Math.max(0, stakes.indexOf(amount)) % 6}
            style={{ '--stack-lift': `${index * 4}px` } as CSSProperties}
          >
            {chipValue(amount)}
          </span>
        ))}
      </span>
      <span className="card-bet-total" aria-hidden="true">
        {total > 0 && money(total)}
      </span>
    </>
  );
  return (
    <>
      {selection ? (
        <button
          className="card-bet"
          type="button"
          aria-label={`Seat ${selection.seat} bet, ${money(total)}`}
          aria-pressed={selection.disabled ? undefined : selection.selected}
          disabled={selection.disabled}
          onClick={selection.onSelect}
        >
          {contents}
        </button>
      ) : (
        <div className="card-bet" role="group" aria-label={`Bet ${money(total)}`}>
          {contents}
        </div>
      )}
      {chips
        .filter((chip) => chip.origin)
        .map((chip) => (
          <ChipFlight key={chip.id} chip={chip} spot={spot} onLand={onLand} />
        ))}
    </>
  );
}

export function ChipRack({
  stakes,
  targets,
  total,
  disabled,
  onPlace,
  onUndo,
  onClear,
  children,
}: {
  stakes: readonly number[];
  targets: ReadonlyMap<number, number>;
  total: number;
  disabled: boolean;
  onPlace: (amount: number, tone: number, button: HTMLButtonElement) => void;
  onUndo: () => void;
  onClear: () => void;
  children: ReactNode;
}) {
  return (
    <div className="card-chip-rack">
      <div className="card-chip-options" role="group" aria-label="Betting chips">
        {stakes.map((amount, index) => (
          <button
            className="wager-chip"
            key={amount}
            type="button"
            data-tone={index % 6}
            aria-label={`Place ${money(amount)} chip`}
            disabled={disabled || !targets.has(total + amount)}
            onClick={(event) => onPlace(amount, index % 6, event.currentTarget)}
          >
            {chipValue(amount)}
          </button>
        ))}
      </div>
      <div className="card-chip-tools">
        <button
          className="card-action"
          type="button"
          disabled={disabled || !total}
          onClick={onUndo}
        >
          <Undo2 size={15} aria-hidden="true" /> Undo
        </button>
        <button
          className="card-action"
          type="button"
          disabled={disabled || !total}
          onClick={onClear}
        >
          <X size={15} aria-hidden="true" /> Clear
        </button>
        {children}
      </div>
    </div>
  );
}
