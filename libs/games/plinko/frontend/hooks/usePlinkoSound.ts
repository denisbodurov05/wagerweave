import { useCallback, useEffect, useRef, useState } from 'react';

const storageKey = 'wagerweave.plinko.sound';
export type PlinkoSound = { muted: boolean; volume: number };
const defaults: PlinkoSound = { muted: false, volume: 40 };

function readSound() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
    return {
      muted: saved.muted === true,
      volume:
        Number.isInteger(saved.volume) && saved.volume >= 0 && saved.volume <= 100
          ? (saved.volume as number)
          : defaults.volume,
    };
  } catch {
    return defaults;
  }
}

export function usePlinkoSound() {
  const [sound, setSound] = useState(readSound);
  const current = useRef(sound);
  const context = useRef<AudioContext | null>(null);

  useEffect(() => {
    current.current = sound;
    try {
      localStorage.setItem(storageKey, JSON.stringify(sound));
    } catch {
      // Sound still works when storage is unavailable.
    }
  }, [sound]);

  useEffect(
    () => () => {
      if (context.current) void context.current.close().catch(() => {});
      context.current = null;
    },
    [],
  );

  const unlock = useCallback(() => {
    if (!window.AudioContext) return;
    try {
      const audio = (context.current ??= new AudioContext());
      if (audio.state === 'suspended') void audio.resume().catch(() => {});
    } catch {
      // Audio is optional and must not interrupt a drop.
    }
  }, []);

  const play = useCallback((cue: 'drop' | 'land') => {
    const audio = context.current;
    const { muted, volume } = current.current;
    if (muted || !volume || audio?.state !== 'running') return;

    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    const now = audio.currentTime;
    const end = now + (cue === 'land' ? 0.2 : 0.09);
    oscillator.frequency.setValueAtTime(cue === 'land' ? 520 : 430, now);
    oscillator.frequency.exponentialRampToValueAtTime(cue === 'land' ? 740 : 270, end);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(volume * 0.0014, now + 0.012);
    gain.gain.linearRampToValueAtTime(0, end);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
    };
    oscillator.start(now);
    oscillator.stop(end);
  }, []);

  return { sound, setSound, unlock, play };
}
