import { useLayoutEffect, useRef, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { chipValue, type TableChip } from './TableChip';

export function ChipFlight({
  chip,
  spot,
  onLand,
}: {
  chip: TableChip;
  spot: RefObject<HTMLSpanElement | null>;
  onLand: (id: number) => void;
}) {
  const token = useRef<HTMLSpanElement>(null);
  const { id, origin, tone } = chip;

  useLayoutEffect(() => {
    if (!origin || !spot.current || !token.current) {
      onLand(id);
      return;
    }
    const target = spot.current.getBoundingClientRect();
    const x = target.left + target.width / 2 - origin.x;
    const y = target.top + target.height / 2 - origin.y;
    const animation = token.current.animate(
      [
        { transform: 'translate(-50%, -50%)' },
        {
          transform: `translate(${x * 0.62}px, ${y * 0.62 - 16}px) translate(-50%, -50%) rotate(20deg)`,
          offset: 0.64,
        },
        { transform: `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(0deg) scale(0.82)` },
      ],
      { duration: 260, easing: 'cubic-bezier(.18,.75,.22,1)', fill: 'forwards' },
    );
    void animation.finished.then(
      () => onLand(id),
      () => undefined,
    );
    return () => animation.cancel();
  }, [id, onLand, origin, spot]);

  return createPortal(
    <span
      ref={token}
      aria-hidden="true"
      className="wager-chip wager-chip-flight"
      data-tone={tone}
      style={{ left: origin?.x, top: origin?.y }}
    >
      {chipValue(chip.amount)}
    </span>,
    document.body,
  );
}
