import type { AutoBetFields } from '../model/autoBet';
function BetAdjustment({
  label,
  mode,
  percent,
  setMode,
  setPercent,
}: {
  label: string;
  mode: 'reset' | 'increase';
  percent: string;
  setMode: (value: 'reset' | 'increase') => void;
  setPercent: (value: string) => void;
}) {
  return (
    <div className="spire-adjustment" role="group" aria-label={label}>
      <span>{label}</span>
      <div>
        <button type="button" aria-pressed={mode === 'reset'} onClick={() => setMode('reset')}>
          Reset
        </button>
        <button
          type="button"
          aria-pressed={mode === 'increase'}
          onClick={() => setMode('increase')}
        >
          Increase by
        </button>
        <label>
          <input
            type="number"
            aria-label={`${label} increase (%)`}
            min="0"
            max="1000"
            step="0.01"
            inputMode="decimal"
            value={percent}
            disabled={mode === 'reset'}
            onChange={(event) => setPercent(event.currentTarget.value)}
          />
          <span aria-hidden="true">%</span>
        </label>
      </div>
    </div>
  );
}

export function AutoBetLimits<Fields extends AutoBetFields>({
  fields,
  setFields,
}: {
  fields: Fields;
  setFields: (fields: Fields) => void;
}) {
  return (
    <>
      <BetAdjustment
        label="On win"
        mode={fields.onWin}
        percent={fields.winIncrease}
        setMode={(onWin) => setFields({ ...fields, onWin })}
        setPercent={(winIncrease) => setFields({ ...fields, winIncrease })}
      />
      <BetAdjustment
        label="On loss"
        mode={fields.onLoss}
        percent={fields.lossIncrease}
        setMode={(onLoss) => setFields({ ...fields, onLoss })}
        setPercent={(lossIncrease) => setFields({ ...fields, lossIncrease })}
      />
      <div className="spire-auto-grid">
        <label>
          Stop on loss ($)
          <input
            type="number"
            min="0"
            max="1000000"
            step="0.01"
            inputMode="decimal"
            placeholder="Off"
            value={fields.loss}
            onChange={(event) => setFields({ ...fields, loss: event.currentTarget.value })}
          />
        </label>
        <label>
          Stop on profit ($)
          <input
            type="number"
            min="0"
            max="1000000"
            step="0.01"
            inputMode="decimal"
            placeholder="Off"
            value={fields.profit}
            onChange={(event) => setFields({ ...fields, profit: event.currentTarget.value })}
          />
        </label>
      </div>
    </>
  );
}
