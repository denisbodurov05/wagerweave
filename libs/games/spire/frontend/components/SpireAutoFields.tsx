import { AutoBetLimits } from '@wagerweave/client-common/reveal/components/AutoBetLimits';
import type { SpireAutoFields as Fields } from '../model/spireAutoBet';
import { SpirePathEditor } from './SpirePathEditor';

export function SpireAutoFields({
  fields,
  setFields,
  locked,
  columns,
  safe,
}: {
  fields: Fields;
  setFields: (value: Fields) => void;
  locked: boolean;
  columns: number;
  safe: number;
}) {
  return (
    <fieldset className="spire-auto-fields" aria-label="Auto Bet settings" disabled={locked}>
      <div className="spire-auto-grid">
        <label>
          Climbs
          <input
            type="number"
            min="1"
            max="100"
            step="1"
            inputMode="numeric"
            value={fields.rounds}
            onChange={(event) => setFields({ ...fields, rounds: event.currentTarget.value })}
            required
          />
        </label>
        <label>
          Cash-out floor
          <input
            type="number"
            min="1"
            max="8"
            step="1"
            inputMode="numeric"
            value={fields.floor}
            onChange={(event) => setFields({ ...fields, floor: event.currentTarget.value })}
            required
          />
        </label>
      </div>
      <SpirePathEditor fields={fields} setFields={setFields} columns={columns} safe={safe} />
      <AutoBetLimits fields={fields} setFields={setFields} />
    </fieldset>
  );
}
