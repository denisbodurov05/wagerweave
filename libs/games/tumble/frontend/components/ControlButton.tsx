import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { SpriteLayout } from '@wagerweave/frontend-runtime/skin';

export function ControlButton({
  label,
  art,
  children,
  overlay,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  art?: string;
  children?: ReactNode;
  overlay?: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      data-art={art ? 'true' : undefined}
      {...props}
    >
      {art ? <img className="ww-control-art" src={art} alt="" draggable={false} /> : children}
      {overlay}
    </button>
  );
}

export type Artwork = (config: SpriteLayout | undefined) => string | undefined;
