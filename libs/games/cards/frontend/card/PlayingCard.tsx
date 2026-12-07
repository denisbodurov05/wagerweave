import { useLayoutEffect, useRef, type CSSProperties, type RefObject } from 'react';
import { Suit, type Card } from '@wagerweave/contracts/cards';

const suits = {
  [Suit.CLUBS]: ['♣', 'clubs'],
  [Suit.DIAMONDS]: ['♦', 'diamonds'],
  [Suit.HEARTS]: ['♥', 'hearts'],
  [Suit.SPADES]: ['♠', 'spades'],
} as const;
const ranks = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

export function cardMark(card: Card) {
  return `${ranks[card.rank]}${suits[card.suit as keyof typeof suits]?.[0] ?? ''}`;
}

export function PlayingCard({
  card,
  order = 0,
  ghost = false,
  deal,
}: {
  card?: Card;
  order?: number;
  ghost?: boolean;
  deal?: {
    shoe: RefObject<HTMLDivElement | null>;
    flightMs: number;
    flipMs: number;
    land?: () => void;
  };
}) {
  const { shoe, flightMs, flipMs, land } = deal ?? {};
  const playingCard = useRef<HTMLDivElement>(null);
  const suit = card && suits[card.suit as keyof typeof suits];
  const rank = card && ranks[card.rank];
  const red = card?.suit === Suit.DIAMONDS || card?.suit === Suit.HEARTS;
  const faceUp = Boolean(suit && rank);

  useLayoutEffect(() => {
    if (!land) return;
    const element = playingCard.current;
    const origin = shoe?.current;
    if (!element || !origin) {
      land();
      return;
    }
    const start = origin.getBoundingClientRect();
    const stop = element.getBoundingClientRect();
    const x = start.left + start.width / 2 - stop.left - stop.width / 2;
    const y = start.top + start.height / 2 - stop.top - stop.height / 2;
    const flight = element.animate(
      [
        { transform: `translate3d(${x}px, ${y}px, 0) rotate(14deg) scale(0.82)` },
        { transform: 'translate3d(0, 0, 0) rotate(0deg) scale(1)' },
      ],
      { duration: flightMs, easing: 'cubic-bezier(0.35, 0.12, 0.3, 1)', fill: 'both' },
    );
    void flight.finished.then(land, () => undefined);
    return () => flight.cancel();
  }, [flightMs, land, shoe]);

  return (
    <div
      ref={playingCard}
      className={`table-playing-card${ghost ? ' table-card-ghost' : ''}${shoe ? ' shoe-playing-card' : ''}`}
      data-flying={land ? true : undefined}
      style={
        {
          '--deal-delay': `${order * 95}ms`,
          '--shoe-flip-duration': shoe ? `${flipMs}ms` : undefined,
        } as CSSProperties
      }
      aria-label={faceUp ? `${rank} of ${suit?.[1]}` : 'Face-down card'}
      aria-hidden={ghost || undefined}
      role="img"
    >
      <div className="table-card-turn" data-up={faceUp}>
        <div className="table-card-back" aria-hidden="true">
          <span>✦</span>
        </div>
        <div className={`table-card-face${red ? ' table-card-red' : ''}`} aria-hidden="true">
          <span className="table-card-corner">
            {rank}
            <small>{suit?.[0]}</small>
          </span>
          <span className="table-card-suit">{suit?.[0]}</span>
          <span className="table-card-corner table-card-other">
            {rank}
            <small>{suit?.[0]}</small>
          </span>
        </div>
      </div>
    </div>
  );
}
