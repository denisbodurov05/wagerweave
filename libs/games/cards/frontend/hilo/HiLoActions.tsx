import { ArrowDown, ArrowUp } from 'lucide-react';
import { Action, type Card, type HiLo } from '@wagerweave/contracts/cards';
import { money } from '../money';
import { HiLoCashOut } from './HiLoCashOut';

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
      <HiLoCashOut
        key={ladder.cashOutMinor.toString()}
        amount={ladder.cashOutMinor}
        from={cashOutFrom}
        disabled={disabled}
        onClick={() => onMove(Action.CASH_OUT)}
      />
    </div>
  );
}
