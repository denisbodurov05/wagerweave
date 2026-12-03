'use client';

import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';

export function Timeline({
  last,
  delay = 500,
  label,
  children,
}: {
  last: number;
  delay?: number;
  label: string;
  children: (step: number) => ReactNode;
}) {
  const [step, setStep] = useState(0);
  const [running, setRunning] = useState(false);
  useEffect(() => {
    if (!running || step >= last) return;
    const timer = window.setTimeout(() => {
      setStep(step + 1);
      if (step + 1 === last) setRunning(false);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [running, step, last, delay]);

  function seek(value: number) {
    setRunning(false);
    setStep(value);
  }

  function toggle() {
    if (!running && step === last) setStep(0);
    setRunning(!running);
  }

  return (
    <div className="replay">
      {children(step)}
      <div className="timeline" aria-label={label}>
        <button
          className="icon-button"
          type="button"
          aria-label="Previous step"
          disabled={!step}
          onClick={() => seek(step - 1)}
        >
          <ChevronLeft size={18} />
        </button>
        <button
          className="icon-button"
          type="button"
          aria-label={running ? 'Pause replay' : 'Play replay'}
          disabled={last < 1}
          onClick={toggle}
        >
          {running ? <Pause size={17} /> : <Play size={17} />}
        </button>
        <button
          className="icon-button"
          type="button"
          aria-label="Next step"
          disabled={step >= last}
          onClick={() => seek(step + 1)}
        >
          <ChevronRight size={18} />
        </button>
        <input
          type="range"
          min={0}
          max={last}
          value={step}
          aria-label={label}
          onChange={(event) => seek(Number(event.currentTarget.value))}
          disabled={last < 1}
        />
        <output>
          {step + 1} / {last + 1}
        </output>
      </div>
    </div>
  );
}
