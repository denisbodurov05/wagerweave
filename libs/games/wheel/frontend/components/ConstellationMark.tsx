import type { CSSProperties } from 'react';
import { constellationFor } from '../model/constellations';
import './constellation.css';

const grid = 24;
const percent = (position: number) => `${(position * 100) / grid}%`;

export function ConstellationMark({ payout, badge }: { payout: number; badge?: boolean }) {
  const { fill, ink, stars, links } = constellationFor(payout);
  return (
    <span
      className="wheel-constellation"
      style={{ '--constellation-fill': fill, '--constellation-ink': ink } as CSSProperties}
      data-badge={badge}
      data-empty={payout === 0}
      aria-hidden="true"
    >
      <span className="wheel-constellation-pattern">
        {links.map(([from, to]) => {
          const [x, y] = stars[from];
          const dx = stars[to][0] - x;
          const dy = stars[to][1] - y;
          return (
            <span
              key={`${from}-${to}`}
              className="wheel-constellation-link"
              style={{
                left: percent(x),
                top: percent(y),
                width: percent(Math.hypot(dx, dy)),
                rotate: `${Math.atan2(dy, dx)}rad`,
              }}
            />
          );
        })}
        {stars.map(([x, y], index) => (
          <span
            key={`${x}-${y}`}
            className="wheel-constellation-star"
            style={{ left: percent(x), top: percent(y) }}
            data-primary={index === 0}
          />
        ))}
      </span>
    </span>
  );
}
