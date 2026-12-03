import type { Round } from '@wagerweave/contracts/rgs';
import { Empty } from '../../../components/Feedback';
import { PlinkoReplay } from './PlinkoReplay';
import { RevealReplay } from './RevealReplay';
import { TumbleReplay } from './TumbleReplay';

export function RoundReplay({ round }: { round: Round }) {
  return (
    <section className="record-section" aria-labelledby="replay-heading">
      <h2 id="replay-heading">Round replay</h2>
      {round.playback ? (
        <TumbleReplay playback={round.playback} />
      ) : round.plinkoPlayback?.board ? (
        <PlinkoReplay replay={round.plinkoPlayback} board={round.plinkoPlayback.board} />
      ) : round.mines ? (
        <RevealReplay snapshot={round.mines} />
      ) : (
        <Empty>Playback is unavailable for this round.</Empty>
      )}
    </section>
  );
}
