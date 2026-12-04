import { useLayoutEffect, useRef, type CSSProperties, type RefObject } from 'react';
import { Suit, type Card } from '@wagerweave/contracts/cards';
import { shoeFlightMs, shoeFlipMs } from './blackjackDeal';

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
  shoe,
  onLand,
}: {
  card?: Card;
  order?: number;
  ghost?: boolean;
  shoe?: RefObject<HTMLDivElement | null>;
  onLand?: () => void;
}) {
  const playingCard = useRef<HTMLDivElement>(null);
  const suit = card && suits[card.suit as keyof typeof suits];
  const rank = card && ranks[card.rank];
  const red = card?.suit === Suit.DIAMONDS || card?.suit === Suit.HEARTS;
  const faceUp = Boolean(suit && rank);

  useLayoutEffect(() => {
    if (!onLand) return;
    const element = playingCard.current;
    const origin = shoe?.current;
    if (!element || !origin) {
      onLand();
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
      { duration: shoeFlightMs, easing: 'cubic-bezier(0.35, 0.12, 0.3, 1)', fill: 'both' },
    );
    void flight.finished.then(onLand, () => undefined);
    return () => flight.cancel();
  }, [onLand, shoe]);

  return (
    <div
      ref={playingCard}
      className={`table-playing-card${ghost ? ' table-card-ghost' : ''}${shoe ? ' shoe-playing-card' : ''}`}
      data-flying={onLand ? true : undefined}
      style={
        {
          '--deal-delay': `${order * 95}ms`,
          '--shoe-flip-duration': shoe ? `${shoeFlipMs}ms` : undefined,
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
