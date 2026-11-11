import { useEffect, useRef, useState } from 'react';

export function useAnimatedValue(target: number, roundId: string | undefined) {
  const [value, setValue] = useState(target);
  const previous = useRef({ roundId, value: target });

  useEffect(() => {
    const from = previous.current.value;
    if (
      previous.current.roundId !== roundId ||
      target <= from ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      previous.current = { roundId, value: target };
      setValue(target);
      return;
    }
    const started = performance.now();
    let frame: number;
    function tick(now: number) {
      const progress = Math.min(1, (now - started) / 330);
      const next = from + (target - from) * (1 - (1 - progress) ** 3);
      previous.current = { roundId, value: next };
      setValue(next);
      if (progress < 1) frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, roundId]);

  return previous.current.roundId !== roundId || target < previous.current.value ? target : value;
}
