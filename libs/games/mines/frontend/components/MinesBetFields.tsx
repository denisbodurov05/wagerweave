import { ChevronDown } from 'lucide-react';
import type { useMinesGame } from '../hooks/useMinesGame';

export function MinesBetFields({
  bet,
  setBet,
  mines,
  setMines,
  locked,
}: ReturnType<typeof useMinesGame>['fields']) {
  return (
    <>
      <label>
        Bet amount
        <span className="spire-bet-field">
          <span aria-hidden="true">$</span>
          <input
            aria-label="Bet amount"
            type="number"
            min="1"
            max="10"
            step="0.1"
            inputMode="decimal"
            value={bet}
            disabled={locked}
            onChange={(event) => setBet(event.target.value)}
          />
        </span>
      </label>
      <label>
        Mines
        <span className="mines-select">
          <select
            aria-label="Mines"
            value={mines}
            disabled={locked}
            onChange={(event) => setMines(Number(event.target.value))}
          >
            {Array.from({ length: 24 }, (_, index) => index + 1).map((count) => (
              <option key={count} value={count}>
                {count}
              </option>
            ))}
          </select>
          <ChevronDown aria-hidden="true" />
        </span>
      </label>
    </>
  );
}
