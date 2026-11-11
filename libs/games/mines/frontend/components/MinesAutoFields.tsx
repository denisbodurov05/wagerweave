import { useState } from 'react';
import { Pencil } from 'lucide-react';
import { AutoBetLimits } from '@wagerweave/client-common/reveal/components/AutoBetLimits';
import { resizeMinesPath, type MinesAutoFields as Fields } from '../model/autoBet';

export function MinesAutoFields({
  fields,
  setFields,
  locked,
  mineCount,
}: {
  fields: Fields;
  setFields: (fields: Fields) => void;
  locked: boolean;
  mineCount: number;
}) {
  const [editing, setEditing] = useState(false);
  const max = 25 - mineCount;
  return (
    <fieldset className="spire-auto-fields" aria-label="Auto Bet settings" disabled={locked}>
      <div className="spire-auto-grid">
        <label>
          Rounds
          <input
            type="number"
            min="1"
            max="100"
            step="1"
            inputMode="numeric"
            value={fields.rounds}
            onChange={(event) => setFields({ ...fields, rounds: event.target.value })}
            required
          />
        </label>
        <label>
          Cash-out picks
          <input
            type="number"
            min="1"
            max={max}
            step="1"
            inputMode="numeric"
            value={fields.picks}
            onChange={(event) => {
              const picks = event.target.value;
              setFields({
                ...fields,
                picks,
                path: resizeMinesPath(
                  fields.path,
                  Math.max(0, Math.min(max, Math.trunc(Number(picks) || 0))),
                ),
              });
            }}
            required
          />
        </label>
      </div>
      <div className="spire-path-editor">
        <div className="spire-path-heading">
          <div>
            <strong>{fields.customPath ? 'Custom path active' : 'Custom path'}</strong>
            <small>Reveal selected tiles in numbered order</small>
          </div>
          <button
            type="button"
            aria-label="Edit custom path"
            aria-expanded={editing && fields.customPath}
            disabled={!fields.customPath}
            onClick={() => setEditing(!editing)}
          >
            <Pencil aria-hidden="true" />
          </button>
          <button
            type="button"
            className="spire-switch"
            role="switch"
            aria-label="Use custom path"
            aria-checked={fields.customPath}
            onClick={() => {
              const picks = Math.max(1, Math.min(max, Number(fields.picks) || 1));
              setFields({
                ...fields,
                customPath: !fields.customPath,
                picks: String(picks),
                path: resizeMinesPath(fields.path, picks),
              });
              setEditing(!fields.customPath);
            }}
          />
        </div>
        {fields.customPath && editing && (
          <div className="mines-path-grid" role="group" aria-label="Custom path">
            {Array.from({ length: 25 }, (_, tile) => {
              const order = fields.path.indexOf(tile);
              return (
                <button
                  key={tile}
                  type="button"
                  aria-label={`Select tile ${tile + 1}`}
                  aria-pressed={order >= 0}
                  disabled={order < 0 && fields.path.length >= max}
                  onClick={() => {
                    const path =
                      order >= 0
                        ? fields.path.filter((value) => value !== tile)
                        : [...fields.path, tile];
                    setFields({ ...fields, path, picks: String(path.length) });
                  }}
                >
                  {order >= 0 ? order + 1 : '·'}
                </button>
              );
            })}
          </div>
        )}
      </div>
      <AutoBetLimits fields={fields} setFields={setFields} />
    </fieldset>
  );
}
