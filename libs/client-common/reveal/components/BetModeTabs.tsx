import { Play, Repeat2 } from 'lucide-react';
export type BetMode = 'manual' | 'auto';
export function BetModeTabs({
  id,
  mode,
  setMode,
  disabled,
}: {
  id: string;
  mode: BetMode;
  setMode: (mode: BetMode) => void;
  disabled: boolean;
}) {
  return (
    <div
      className="spire-tabs"
      role="tablist"
      aria-label="Bet mode"
      onKeyDown={(event) => {
        if (disabled || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const next =
          event.key === 'Home'
            ? 'manual'
            : event.key === 'End'
              ? 'auto'
              : mode === 'manual'
                ? 'auto'
                : 'manual';
        setMode(next);
        event.currentTarget.querySelector<HTMLButtonElement>(`[data-tab="${next}"]`)?.focus();
      }}
    >
      {(
        [
          ['manual', 'Manual', Play],
          ['auto', 'Auto Bet', Repeat2],
        ] as const
      ).map(([key, label, Icon]) => (
        <button
          key={key}
          id={`${id}-${key}`}
          data-tab={key}
          type="button"
          role="tab"
          aria-selected={mode === key}
          aria-controls={`${id}-panel`}
          tabIndex={mode === key ? 0 : -1}
          disabled={disabled}
          onClick={() => setMode(key)}
        >
          <Icon aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  );
}
