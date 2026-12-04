import type { CSSProperties, RefObject } from 'react';
import { Result, type Snapshot } from '@wagerweave/contracts/cards';
import { BetSpot, type TableChip } from './BettingChips';
import {
  blackjackHands,
  blackjackPlayerHands,
  blackjackSeats,
  centerSeat,
  dealerSeat,
  type BlackjackHands as DealtHands,
  type BlackjackSlot,
} from './blackjackDeal';
import { PlayingCard } from './PlayingCard';

export type BlackjackPresentation = {
  roundId: string;
  hands: DealtHands;
  flights: readonly (BlackjackSlot & { land: () => void })[];
  cardCounts: Partial<Record<number, number>>;
};

const handResults: Partial<Record<Result, { label: string; tone: string }>> = {
  [Result.BLACKJACK]: { label: 'Blackjack', tone: 'blackjack' },
  [Result.WIN]: { label: 'Won', tone: 'win' },
  [Result.PUSH]: { label: 'Push', tone: 'push' },
  [Result.BUST]: { label: 'BUST', tone: 'bust' },
  [Result.LOSS]: { label: 'Lost', tone: 'loss' },
};

function CardRow({
  seat,
  hands,
  flights,
  cardCount,
  shoe,
  showPlaceholders,
}: {
  seat: number;
  hands: DealtHands;
  flights?: BlackjackPresentation['flights'];
  cardCount?: number;
  shoe: RefObject<HTMLDivElement | null>;
  showPlaceholders: boolean;
}) {
  const cards = hands[seat] ?? [];
  const slots = Math.max(2, cardCount ?? cards.length);
  return (
    <div className="card-hand" style={{ '--blackjack-card-count': slots } as CSSProperties}>
      {Array.from({ length: showPlaceholders || cards.length ? slots : 0 }, (_, index) => (
        <PlayingCard
          key={index}
          card={cards[index]}
          ghost={index >= cards.length}
          shoe={shoe}
          onLand={flights?.find((flight) => flight.seat === seat && flight.index === index)?.land}
        />
      ))}
    </div>
  );
}

export function BlackjackHands({
  round,
  display,
  shoe,
  chips,
  stakes,
  selected,
  locked,
  onSelect,
  onLand,
}: {
  round?: Snapshot;
  display?: BlackjackPresentation;
  shoe: RefObject<HTMLDivElement | null>;
  chips: readonly TableChip[];
  stakes: readonly number[];
  selected: number;
  locked: boolean;
  onSelect: (seat: number) => void;
  onLand: (id: number) => void;
}) {
  const hands = display?.hands ?? blackjackHands(round);
  const id = display?.roundId ?? round?.roundId ?? 'empty';
  const visibleRound = id === round?.roundId ? round : undefined;
  const scores = visibleRound?.blackjack;
  const players = blackjackPlayerHands(visibleRound);
  const activeSeat =
    scores && round?.result === Result.ACTIVE ? scores.activeSeat || centerSeat : 0;

  return (
    <>
      <div className="blackjack-shoe" ref={shoe} role="img" aria-label="Card shoe">
        <span aria-hidden="true">✦</span>
      </div>
      <div className="card-felt-mark" aria-hidden="true">
        ♠
      </div>
      <section
        className="card-seat blackjack-dealer"
        data-seat={dealerSeat}
        aria-label="Dealer hand"
      >
        <div className="card-seat-label">Dealer {scores && <span>{scores.dealerTotal}</span>}</div>
        <CardRow
          key={id}
          seat={dealerSeat}
          hands={hands}
          flights={display?.flights}
          cardCount={display?.cardCounts[dealerSeat]}
          shoe={shoe}
          showPlaceholders
        />
      </section>
      <div className="blackjack-seats">
        {blackjackSeats.map((seat) => {
          const hand = players.find((player) => player.seat === seat);
          const result = hand && handResults[hand.result];
          const stack = chips.filter((chip) => chip.seat === seat);
          return (
            <section
              className="card-seat blackjack-seat"
              data-seat={seat}
              data-turn={activeSeat === seat || undefined}
              data-selected={(!locked && selected === seat) || undefined}
              data-outcome={result?.tone}
              key={seat}
              aria-label={`Seat ${seat} hand`}
            >
              <div className="card-seat-label">
                {seat}
                {hand && (
                  <span>
                    {hand.total}
                    {hand.soft && ' soft'}
                  </span>
                )}
              </div>
              <CardRow
                key={id}
                seat={seat}
                hands={hands}
                flights={display?.flights}
                cardCount={display?.cardCounts[seat]}
                shoe={shoe}
                showPlaceholders={stack.length > 0 || (!locked && selected === seat)}
              />
              <BetSpot
                chips={stack}
                stakes={stakes}
                selection={{
                  seat,
                  selected: selected === seat,
                  disabled: locked,
                  onSelect: () => onSelect(seat),
                }}
                onLand={onLand}
              />
              <div className="blackjack-hand-result">
                {result?.label ??
                  (hand?.cards.length === 2 && hand.total === 21 ? 'Blackjack' : '')}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
