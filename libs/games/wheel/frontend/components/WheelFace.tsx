import { useMemo, type CSSProperties } from 'react';
import { constellationFor } from '../model/constellations';
import { ConstellationMark } from './ConstellationMark';
import './wheel-face.css';

function wheelGeometry(multipliers: readonly number[]) {
  const step = 360 / multipliers.length;
  const sectors = multipliers.map((multiplier, index) => {
    const { fill } = constellationFor(multiplier);
    return {
      multiplier,
      index,
      style: { '--sector-angle': `${index * step}deg` } as CSSProperties,
      wedge: `${fill} ${index * step}deg ${(index + 1) * step}deg`,
    };
  });
  return {
    sectors,
    style: {
      '--wheel-sectors': `conic-gradient(from ${-step / 2}deg, ${sectors.map((sector) => sector.wedge).join(', ')})`,
      '--sector-step': `${step}deg`,
      '--sector-start': `${-step / 2}deg`,
    } as CSSProperties,
  };
}

export function WheelFace({
  multipliersHundredths,
  rotation = 0,
  duration = 0,
  selected,
}: {
  multipliersHundredths: readonly number[];
  rotation?: number;
  duration?: number;
  selected?: number;
}) {
  const { sectors, style } = useMemo(
    () => wheelGeometry(multipliersHundredths),
    [multipliersHundredths],
  );
  return (
    <div className="wheel-face" style={style} aria-hidden="true">
      <div className="wheel-face-pointer" />
      <div
        className="wheel-face-rotor"
        style={{ transform: `rotate(${rotation}deg)`, transitionDuration: `${duration}ms` }}
      >
        <div className="wheel-face-disc">
          {sectors.map(({ index, multiplier, style: sectorStyle }) => (
            <div
              className="wheel-face-sector"
              data-selected={selected === index}
              style={sectorStyle}
              key={index}
            >
              {selected === index && <div className="wheel-face-sector-outline" />}
              <span className="wheel-face-symbol" data-multiplier-hundredths={multiplier}>
                <ConstellationMark payout={multiplier} />
              </span>
            </div>
          ))}
        </div>
      </div>
      <div className="wheel-face-hub" data-lit={selected !== undefined}>
        <span>✦</span>
      </div>
    </div>
  );
}
