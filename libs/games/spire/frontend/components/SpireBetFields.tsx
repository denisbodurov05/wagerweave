import { SpireRisk } from '@wagerweave/contracts/mines';
import { spireRisks } from '../model/spireRisk';

export function SpireBetFields({
  bet,
  setBet,
  risk,
  selectRisk,
  locked,
  legacyOffer,
  safe,
  columns,
}: {
  bet: string;
  setBet: (value: string) => void;
  risk: SpireRisk | undefined;
  selectRisk: (value: SpireRisk) => void;
  locked: boolean;
  legacyOffer: boolean;
  safe: number;
  columns: number;
}) {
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
      <div className="spire-risk" role="group" aria-label="Risk">
        <span>Risk</span>
        <div className="spire-risk-options">
          {spireRisks.map((mode) => (
            <button
              type="button"
              key={mode.value}
              aria-pressed={risk === mode.value || (legacyOffer && mode.value === SpireRisk.MEDIUM)}
              disabled={locked || (legacyOffer && mode.value !== SpireRisk.MEDIUM)}
              onClick={() => selectRisk(mode.value)}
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
                <path d={`M12 16L${mode.needle}`} />
                <circle cx="12" cy="16" r="1.3" fill="currentColor" stroke="none" />
              </svg>
              {mode.label}
            </button>
          ))}
        </div>
        <small>
          {safe} safe {safe === 1 ? 'path' : 'paths'} · {columns} tiles per floor
        </small>
        {legacyOffer && <small>Publish an updated offer to enable all three risk modes.</small>}
      </div>
    </>
  );
}
