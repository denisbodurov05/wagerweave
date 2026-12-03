import { ArrowUp, Bomb, Diamond } from 'lucide-react';
import type { CSSProperties } from 'react';
import { Variant, type Snapshot } from '@wagerweave/contracts/mines';
import { spireLayout } from '@wagerweave/spire-frontend/risk-layout';
import { Timeline } from './Timeline';

export function RevealReplay({ snapshot }: { snapshot: Snapshot }) {
  const tower = snapshot.variant === Variant.SPIRE;
  const columns = tower ? spireLayout(snapshot.spireRisk, snapshot.mineCount).columns : 5;
  const rows = tower ? 8 : 5;
  return (
    <Timeline label="Reveal step" last={snapshot.picks.length}>
      {(step) => {
        const picked = new Set(snapshot.picks.slice(0, step));
        return (
          <div className="reveal-trace">
            <div className="replay-caption">
              <strong>{tower ? 'Moon Spire' : 'Casino Mines'}</strong>
              <span>
                {step} of {snapshot.picks.length} picks
              </span>
            </div>
            <div
              className="reveal-grid"
              aria-label="Recorded tile picks"
              style={{ '--columns': columns } as CSSProperties}
            >
              {Array.from({ length: columns * rows }, (_, index) => {
                const tile = tower
                  ? (rows - 1 - Math.floor(index / columns)) * columns + (index % columns)
                  : index;
                const revealed = picked.has(tile);
                const mine =
                  snapshot.mineTiles.includes(tile) && (revealed || step === snapshot.picks.length);
                return (
                  <span
                    key={tile}
                    className="trace-symbol"
                    data-tile={mine ? 'mine' : revealed ? 'safe' : 'hidden'}
                    aria-label={`Tile ${tile + 1}${mine ? ' mine' : revealed ? ' safe' : ''}`}
                  >
                    {mine ? (
                      <Bomb size={18} aria-hidden="true" />
                    ) : revealed ? (
                      tower ? (
                        <ArrowUp size={18} aria-hidden="true" />
                      ) : (
                        <Diamond size={18} aria-hidden="true" />
                      )
                    ) : (
                      tile + 1
                    )}
                  </span>
                );
              })}
            </div>
          </div>
        );
      }}
    </Timeline>
  );
}
