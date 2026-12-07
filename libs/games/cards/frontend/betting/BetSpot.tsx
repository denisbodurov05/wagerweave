import { useMemo, useRef, type CSSProperties } from 'react';
import { money } from '../money';
import { ChipFlight } from './ChipFlight';
import { chipStack } from './chipWagers';
import { chipValue, type TableChip } from './TableChip';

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
