import { ConstellationMark } from './ConstellationMark';
import { StarWheelLogo } from './StarWheelLogo';
import './wheel-art.css';

export function WheelArt({
  branded = false,
  eager = false,
}: {
  branded?: boolean;
  eager?: boolean;
}) {
  return (
    <div className="wheel-cover" data-branded={branded} aria-hidden="true">
      {branded && (
        <div className="wheel-cover-title">
          <StarWheelLogo decorative eager={eager} />
        </div>
      )}
      <div className="wheel-cover-orion">
        <ConstellationMark payout={300} />
      </div>
      <div className="wheel-cover-lyra">
        <ConstellationMark payout={20} />
      </div>
      <div className="wheel-cover-disc">
        <span>✦</span>
      </div>
    </div>
  );
}
