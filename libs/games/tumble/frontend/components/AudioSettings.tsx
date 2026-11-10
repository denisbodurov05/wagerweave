import { useGame } from '../store/game';

const volumeControls = [
  { channel: 'sfx', label: 'Sound effects' },
  { channel: 'soundtrack', label: 'Soundtrack' },
] as const;

export function AudioSettings() {
  const mix = useGame((state) => state.audioMix);
  const setVolume = useGame((state) => state.setVolume);

  return volumeControls.map(({ channel, label }) => {
    const percent = Math.round(mix[channel] * 100);
    return (
      <label className="ww-volume-setting" key={channel}>
        <span className="ww-volume-label">
          {label}
          <span aria-hidden="true">{percent}%</span>
        </span>
        <input
          type="range"
          min="0"
          max="100"
          value={percent}
          aria-label={`${label} volume`}
          aria-valuetext={`${percent}%`}
          onChange={(event) => setVolume(channel, event.currentTarget.valueAsNumber / 100)}
        />
      </label>
    );
  });
}
