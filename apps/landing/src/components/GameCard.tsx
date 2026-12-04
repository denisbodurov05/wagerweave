import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { demoHref, gameHref, type Game } from '../data/games';
import { GameArt } from './GameArt';

export function GameCard({ game }: { game: Game }) {
  const href = gameHref(game);
  return (
    <article className="game-card">
      <Link className="game-card-art" href={href} aria-label={`About ${game.name}`}>
        <GameArt game={game.id} theme={'theme' in game ? game.theme : undefined} branded />
      </Link>
      <div className="game-card-info">
        <div>
          <h3>
            <Link href={href}>{game.name}</Link>
          </h3>
          <p className="eyebrow">{game.category}</p>
        </div>
        <Link className="card-play" href={demoHref(game)} aria-label={`Play ${game.name} demo`}>
          Play demo <ArrowUpRight size={17} aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
