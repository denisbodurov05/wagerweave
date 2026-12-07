import type { Snapshot } from '@wagerweave/contracts/cards';
import { BetSpot } from '../betting/BetSpot';
import type { TableChip } from '../betting/TableChip';
import { PlayingCard } from '../card/PlayingCard';

export function HiLoTable({
  round,
  chips,
  stakes,
  onLand,
}: {
  round?: Snapshot;
  chips: readonly TableChip[];
  stakes: readonly number[];
  onLand: (id: number) => void;
}) {
  const cards = round?.cards ?? [];
  const previous = cards.at(-2);
  const current = cards.at(-1);
  const streak = round?.hilo?.streak;
  const roundKey = round?.roundId ?? 'empty';

  return (
    <div className="hilo-stage">
      {cards.length > 0 && (
        <section className="hilo-history" aria-label="Round cards">
          <span>Round cards</span>
          <ol>
            {cards.map((card, index) => (
              <li key={index} aria-current={index === cards.length - 1 ? 'true' : undefined}>
                <PlayingCard card={card} />
              </li>
            ))}
          </ol>
        </section>
      )}
      <div className="hilo-track" aria-label="HiLo cards">
        <div className="hilo-side-card">
          <PlayingCard key={roundKey} card={previous} ghost={!previous} />
        </div>
        <div className="hilo-main-card">
          <PlayingCard key={`${roundKey}-${cards.length}`} card={current} ghost={!current} />
        </div>
        <div className="hilo-side-card hilo-next-card">
          <PlayingCard ghost />
        </div>
      </div>
      <div className="hilo-round-details">
        <BetSpot chips={chips} stakes={stakes} onLand={onLand} />
        {streak !== undefined && (
          <div className="hilo-streak" aria-label={`${streak} of 5 correct picks`}>
            {Array.from({ length: 5 }, (_, step) => (
              <span key={step} data-filled={step < streak} />
            ))}
            <strong>{streak} / 5 correct</strong>
          </div>
        )}
      </div>
    </div>
  );
}
