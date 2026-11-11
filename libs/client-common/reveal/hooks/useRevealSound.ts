import { useEffect, useRef, useState } from 'react';

const soundKey = 'wagerweave.mines.sound';

function readSound() {
  try {
    const saved = JSON.parse(localStorage.getItem(soundKey) ?? '{}');
    return {
      muted: saved.muted === true,
      volume:
        Number.isInteger(saved.volume) && saved.volume >= 0 && saved.volume <= 100
          ? (saved.volume as number)
          : 40,
    };
  } catch {
    return { muted: false, volume: 40 };
  }
}

export function useRevealSound() {
  const [sound, setSound] = useState(readSound);
  const current = useRef(sound);
  const context = useRef<AudioContext | null>(null);

  useEffect(() => {
    current.current = sound;
    try {
      localStorage.setItem(soundKey, JSON.stringify(sound));
    } catch {
      // The setting still applies for this visit.
    }
  }, [sound]);

  useEffect(
    () => () => {
      void context.current?.close().catch(() => {});
      context.current = null;
    },
    [],
  );

  function unlock() {
    if (!window.AudioContext || current.current.muted || !current.current.volume) return;
    try {
      const audio = (context.current ??= new AudioContext());
      if (audio.state === 'suspended') void audio.resume().catch(() => {});
    } catch {
      // Audio support is optional.
    }
  }

  function play(hit: boolean) {
    const audio = context.current;
    const { muted, volume } = current.current;
    if (muted || !volume || audio?.state !== 'running') return;

    const tone = audio.createOscillator();
    const gain = audio.createGain();
    const now = audio.currentTime;
    const end = now + (hit ? 0.3 : 0.19);
    tone.type = hit ? 'triangle' : 'sine';
    tone.frequency.setValueAtTime(hit ? 155 : 620, now);
    tone.frequency.exponentialRampToValueAtTime(hit ? 42 : 1050, end);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(volume * 0.0014, now + 0.015);
    gain.gain.linearRampToValueAtTime(0, end);
    tone.connect(gain).connect(audio.destination);
    tone.onended = () => {
      tone.disconnect();
      gain.disconnect();
    };
    tone.start(now);
    tone.stop(end);
  }

  return { sound, setSound, unlock, play };
}
