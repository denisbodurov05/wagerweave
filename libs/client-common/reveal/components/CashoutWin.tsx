import { useId } from 'react';
import { GemSparkleShapes } from './RevealTileArt';

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export function GoldCoin({ summit = false }: { summit?: boolean }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <span className="spire-coin" data-summit={summit ? '' : undefined} aria-hidden="true">
      <span className="spire-coin-halo" />
      <span className="spire-coin-spin">
        <svg className="spire-coin-art" viewBox="0 0 64 64">
          <defs>
            <linearGradient id={`${id}-gold`} x1="0" y1="0" x2="0.8" y2="1">
              <stop stopColor="#fff0b3" />
              <stop offset="0.5" stopColor="#f7c65c" />
              <stop offset="1" stopColor="#d69227" />
            </linearGradient>
          </defs>
          <ellipse cx="32" cy="35" rx="26" ry="26" fill="#a86720" />
          <circle
            cx="32"
            cy="29"
            r="26"
            fill={`url(#${id}-gold)`}
            stroke="#f9d37a"
            strokeWidth="1.5"
          />
          <circle cx="32" cy="29" r="20.5" fill="#e9ac37" stroke="#fff0b5" strokeWidth="1.5" />
          <circle
            cx="32"
            cy="29"
            r="23"
            fill="none"
            stroke="#ba7d22"
            strokeWidth="1.1"
            strokeDasharray="1 3"
          />
          <path
            d="m32 14 4.5 9.1 10 1.5-7.3 7.1 1.8 10L32 37l-9 4.7 1.8-10-7.3-7.1 10-1.5Z"
            fill="#bd7d25"
            stroke="#ffdf8c"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <svg className="spire-coin-sparkles" viewBox="0 0 64 64" aria-hidden="true">
        <GemSparkleShapes />
      </svg>
    </span>
  );
}

export function CashoutWin({ amount, summit }: { amount: bigint; summit: boolean }) {
  return (
    <section
      className="spire-cashout"
      data-summit={summit ? '' : undefined}
      aria-label="Cashout win"
      aria-live="polite"
    >
      <GoldCoin summit={summit} />
      <div>
        <span>{summit ? 'Tower cleared' : 'Cashout'}</span>
        <strong>{currency.format(Number(amount) / 100)}</strong>
      </div>
    </section>
  );
}
