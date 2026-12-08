import { useState } from 'react';
import type { Outcome } from '@wagerweave/contracts/shell';

const cups = [0, 1, 2];

export function ShellReplay({ outcome }: { outcome: Outcome }) {
  const [revealed, setRevealed] = useState(true);
  const hit = outcome.ballCups.includes(outcome.pickedCup);

  return (
    <div className="shell-replay">
      <ol className="shell-replay-cups" aria-label="Shell cups">
        {cups.map((cup) => {
          const picked = cup === outcome.pickedCup;
          const ball = revealed && outcome.ballCups.includes(cup);
          return (
            <li key={cup} data-picked={picked || undefined}>
              <span className="shell-replay-cup" aria-hidden="true">
                {ball && <i />}
              </span>
              <strong>Cup {cup + 1}</strong>
              <span>
                {revealed ? (ball ? 'Ball' : 'Empty') : 'Covered'}
                {picked && ' · Picked'}
              </span>
            </li>
          );
        })}
      </ol>
      <div className="replay-caption">
        <button className="button secondary" type="button" onClick={() => setRevealed(!revealed)}>
          {revealed ? 'Replay round' : 'Reveal cups'}
        </button>
        <span role="status">
          {revealed ? (hit ? 'Ball found' : 'Empty cup picked') : 'Pick recorded'}
        </span>
      </div>
    </div>
  );
}
