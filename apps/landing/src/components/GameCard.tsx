import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { demoHref, type Game } from '../data/games';
import { GameArt } from './GameArt';

export function GameCard({ game }: { game: Game }) {
  return (
    <article className="game-card">
      <Link className="game-card-art" href={`/games/${game.id}`} aria-label={`About ${game.name}`}>
        <GameArt game={game.id} branded />
      </Link>
      <div className="game-card-info">
        <div>
          <h3>
            <Link href={`/games/${game.id}`}>{game.name}</Link>
          </h3>
          <p className="eyebrow">{game.category}</p>
        </div>
        <Link className="card-play" href={demoHref(game.id)} aria-label={`Play ${game.name} demo`}>
          Play demo <ArrowUpRight size={17} aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
