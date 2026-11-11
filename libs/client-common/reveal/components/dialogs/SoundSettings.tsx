import type { useRevealSound } from '../../hooks/useRevealSound';

export function SoundSettings({
  sound,
  setSound,
}: Pick<ReturnType<typeof useRevealSound>, 'sound' | 'setSound'>) {
  const toggleSound = () => setSound((current) => ({ ...current, muted: !current.muted }));
  return (
    <div className="mines-dialog-card mines-sound-settings">
      <label>
        <span>
          Sound effects volume <strong>{sound.volume}%</strong>
        </span>
        <input
          type="range"
          aria-label="Sound effects volume"
          min="0"
          max="100"
          value={sound.volume}
          onChange={(event) => setSound({ ...sound, volume: Number(event.target.value) })}
        />
      </label>
      <label>
        <input type="checkbox" checked={sound.muted} onChange={toggleSound} /> Mute sound
      </label>
    </div>
  );
}
