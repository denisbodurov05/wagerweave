import type { ReactNode } from 'react';
import { Undo2, X } from 'lucide-react';
import { money } from '../money';
import { chipValue } from './TableChip';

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
