import type { Round } from '@wagerweave/contracts/rgs';
import { Empty } from '../../../components/Feedback';
import { PlinkoReplay } from './PlinkoReplay';
import { RevealReplay } from './RevealReplay';
import { ShellReplay } from './ShellReplay';
import { TumbleReplay } from './TumbleReplay';
import { WheelReplay } from './WheelReplay';

export function RoundReplay({ round }: { round: Round }) {
  return (
    <section className="record-section" aria-labelledby="replay-heading">
      <h2 id="replay-heading">Round replay</h2>
      {round.playback ? (
        <TumbleReplay playback={round.playback} />
      ) : round.plinkoPlayback?.board ? (
        <PlinkoReplay replay={round.plinkoPlayback} board={round.plinkoPlayback.board} />
      ) : round.wheelPlayback?.paytable ? (
        <WheelReplay
          key={round.wheelPlayback.roundId}
          playback={round.wheelPlayback}
          paytable={round.wheelPlayback.paytable}
        />
      ) : round.shellPlayback ? (
        <ShellReplay key={round.shellPlayback.roundId} outcome={round.shellPlayback} />
      ) : round.mines ? (
        <RevealReplay snapshot={round.mines} />
      ) : round.cards ? (
        <dl className="card-round-replay">
          {round.cards.blackjack && (
            <div>
              <dt>Dealer · {round.cards.blackjack.dealerTotal}</dt>
              <dd>{round.cards.blackjack.dealerCards.map(cardMark).join(' · ')}</dd>
            </div>
          )}
          {round.cards.blackjack?.hands.length ? (
            round.cards.blackjack.hands.map((hand) => (
              <div key={hand.seat}>
                <dt>
                  Seat {hand.seat} · {hand.total}
                </dt>
                <dd>{hand.cards.map(cardMark).join(' · ')}</dd>
              </div>
            ))
          ) : (
            <div>
              <dt>
                {round.cards.blackjack
                  ? `Player · ${round.cards.blackjack.playerTotal}`
                  : `HiLo · ${round.cards.hilo?.streak ?? 0} correct picks`}
              </dt>
              <dd>{round.cards.cards.map(cardMark).join(' · ')}</dd>
            </div>
          )}
        </dl>
      ) : (
        <Empty>Playback is unavailable for this round.</Empty>
      )}
    </section>
  );
}
import { cardMark } from '@wagerweave/cards-frontend/playing-card';
