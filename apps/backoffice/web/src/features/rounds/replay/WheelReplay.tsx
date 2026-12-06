import type { Outcome, Paytable } from '@wagerweave/contracts/wheel';
import { WheelFace } from '@wagerweave/wheel-frontend/face';
import {
  constellationFor,
  formatMultiplier,
  nextRotation,
  payoutMultipliers,
  restingRotation,
} from '@wagerweave/wheel-frontend/model';
import { RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { usd } from '../../../lib/format';

export function WheelReplay({ playback, paytable }: { playback: Outcome; paytable: Paytable }) {
  const { sectorIndex, payoutMinor } = playback;
  const multipliers = useMemo(() => payoutMultipliers(paytable), [paytable]);
  const multiplier = multipliers[sectorIndex];
  const count = multipliers.length;
  const [rotation, setRotation] = useState(() => restingRotation(sectorIndex, count));
  const resting = restingRotation(sectorIndex, count);
  return (
    <div className="wheel-replay">
      <div className="wheel-replay-board">
        <WheelFace
          multipliersHundredths={multipliers}
          rotation={rotation}
          duration={rotation === resting ? 0 : 2700}
          selected={sectorIndex}
        />
      </div>
      <div className="wheel-replay-details">
        <strong>{formatMultiplier(multiplier)}</strong>
        <span>{constellationFor(multiplier).name}</span>
        <span>Payout {usd(payoutMinor)}</span>
        <button
          className="button secondary"
          type="button"
          onClick={() => setRotation((current) => nextRotation(current, sectorIndex, count))}
        >
          <RotateCcw size={16} aria-hidden="true" /> Replay spin
        </button>
      </div>
    </div>
  );
}
