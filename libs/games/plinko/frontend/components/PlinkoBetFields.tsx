import { ChevronDown } from 'lucide-react';
import { Risk } from '@wagerweave/contracts/plinko';
import type { PlinkoRoundControls } from '../hooks/usePlinkoRounds';
import { display } from '../model/rounds';

export const risks = [
  { label: 'Low', value: Risk.LOW, needle: '6 12', tone: 'low' },
  { label: 'Medium', value: Risk.MEDIUM, needle: '12 6', tone: 'medium' },
  { label: 'High', value: Risk.HIGH, needle: '18 12', tone: 'high' },
];
const ballCounts = [1, 2, 5, 10];

export function PlinkoBetFields({
  betText,
  setBetText,
  betValid,
  stakeError,
  minBet,
  maxBet,
  maxPayout,
  configurable,
  selection,
  select,
  locked,
  lines,
  wager,
}: Pick<
  PlinkoRoundControls,
  | 'betText'
  | 'setBetText'
  | 'betValid'
  | 'stakeError'
  | 'minBet'
  | 'maxBet'
  | 'maxPayout'
  | 'configurable'
  | 'selection'
  | 'select'
  | 'locked'
  | 'lines'
  | 'wager'
>) {
  return (
    <>
      <label>
        <span className="plinko-option-heading">
          Bet per ball {maxPayout !== undefined && <small>Max {display(maxPayout)} per ball</small>}
        </span>
        <span className="plinko-bet-field">
          <span aria-hidden="true">$</span>
          <input
            type="number"
            inputMode="decimal"
            aria-label="Bet per ball"
            aria-invalid={!betValid}
            aria-describedby={betValid ? undefined : 'plinko-bet-error'}
            min={minBet}
            max={maxBet}
            step="0.10"
            value={betText}
            disabled={locked}
            onChange={(event) => setBetText(event.currentTarget.value)}
            onBlur={() => {
              if (betValid) setBetText(Number(betText).toFixed(2));
            }}
          />
        </span>
        {stakeError && <small id="plinko-bet-error">{stakeError}</small>}
      </label>
      {configurable && (
        <>
          <div className="plinko-options" role="group" aria-label="Risk">
            <span>Risk</span>
            <div className="plinko-segments">
              {risks.map(({ label, value, needle, tone }) => (
                <button
                  key={value}
                  type="button"
                  data-risk={tone}
                  aria-pressed={selection.risk === value}
                  disabled={locked}
                  onClick={() => select({ risk: value })}
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    aria-hidden="true"
                  >
                    <path d="M3 17a9 9 0 1 1 18 0" opacity=".65" />
                    <path d={`M12 16L${needle}`} />
                    <circle cx="12" cy="16" r="1.3" fill="currentColor" stroke="none" />
                  </svg>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <label>
            Lines
            <span className="plinko-select">
              <select
                aria-label="Lines"
                value={selection.rows}
                disabled={locked}
                onChange={(event) => select({ rows: Number(event.target.value) })}
              >
                {lines.map((rows) => (
                  <option key={rows} value={rows}>
                    {rows}
                  </option>
                ))}
              </select>
              <ChevronDown aria-hidden="true" />
            </span>
          </label>
          <div className="plinko-options" role="group" aria-label="Balls">
            <span>Balls {betValid && <small>{display(wager)} total</small>}</span>
            <div className="plinko-segments">
              {ballCounts.map((balls) => (
                <button
                  key={balls}
                  type="button"
                  aria-pressed={selection.balls === balls}
                  disabled={locked}
                  onClick={() => select({ balls })}
                >
                  {balls}
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </>
  );
}
