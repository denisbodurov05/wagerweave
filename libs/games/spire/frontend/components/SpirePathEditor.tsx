import { useState } from 'react';
import { ArrowUp, Pencil } from 'lucide-react';
import type { SpireAutoFields } from '../model/spireAutoBet';

export function SpirePathEditor({
  fields,
  setFields,
  columns,
  safe,
}: {
  fields: SpireAutoFields;
  setFields: (value: SpireAutoFields) => void;
  columns: number;
  safe: number;
}) {
  const [editing, setEditing] = useState(false);
  const floor = Math.max(1, Math.min(8, Math.trunc(Number(fields.floor) || 1)));
  const multiplier = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(
    0.96 * (columns / safe) ** floor,
  );
  return (
    <div className="spire-path-editor">
      <div className="spire-path-heading">
        <div>
          <strong>{fields.customPath ? 'Custom path active' : 'Custom path'}</strong>
          <small>Cash out at {multiplier}×</small>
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
            setFields({ ...fields, customPath: !fields.customPath });
            setEditing(!fields.customPath);
          }}
        />
      </div>
      {fields.customPath && editing && (
        <div className="spire-path-rows" role="group" aria-label="Custom path">
          {Array.from({ length: 8 }, (_, index) => 7 - index).map((row) => (
            <div className="spire-path-row" key={row} data-unused={row >= floor ? '' : undefined}>
              <span>Floor {row + 1}</span>
              <div style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
                {Array.from({ length: columns }, (_, column) => (
                  <button
                    key={column}
                    type="button"
                    aria-label={`Floor ${row + 1}, path ${column + 1}`}
                    aria-pressed={row < floor && fields.path[row] === column}
                    disabled={row >= floor}
                    onClick={() => {
                      const path = [...fields.path];
                      path[row] = column;
                      setFields({ ...fields, path });
                    }}
                  >
                    {fields.path[row] === column && row < floor ? (
                      <ArrowUp aria-hidden="true" />
                    ) : (
                      column + 1
                    )}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
