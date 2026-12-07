import { useEffect, useState } from 'react';
import { money } from '../money';

export function HiLoCashOut({
  amount,
  from,
  disabled,
  onClick,
}: {
  amount: bigint;
  from?: bigint;
  disabled: boolean;
  onClick: () => void;
}) {
  const [shown, setShown] = useState(from ?? amount);

  useEffect(() => {
    if (from === undefined) return;
    const first = from;
    const increase = Number(amount - first);
    const start = performance.now();
    let frame: number;
    function count(now: number) {
      const progress = Math.min(1, (now - start) / 650);
      if (progress === 1) {
        setShown(amount);
        return;
      }
      const eased = 1 - (1 - progress) ** 3;
      setShown(first + BigInt(Math.floor(increase * eased)));
      frame = requestAnimationFrame(count);
    }
    frame = requestAnimationFrame(count);
    return () => cancelAnimationFrame(frame);
  }, [amount, from]);

  return (
    <button
      className="card-action card-action-cash"
      type="button"
      aria-label={amount > 0n ? `Cash out ${money(amount)}` : 'Cash out'}
      disabled={disabled || amount === 0n}
      onClick={onClick}
    >
      <span>
        Cash out
        {amount > 0n && (
          <small aria-hidden="true" data-earned={from !== undefined || undefined}>
            {money(shown)}
          </small>
        )}
      </span>
    </button>
  );
}
