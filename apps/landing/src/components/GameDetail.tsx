import Link from 'next/link';
import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import { games, themes } from '../data/games';
import type { Game } from '../data/games';
import { GamePlayer } from './GamePlayer';

export function GameDetail({ game }: { game: Game }) {
  return (
    <article className="game-detail shell">
      <Link className="back-link" href="/games">
        <ArrowLeft size={16} /> Back to the collection
      </Link>
      <div className="game-detail-heading">
        <div>
          <p className="eyebrow">{game.category}</p>
          <h1>
            {game.name}
            <span className="title-period">.</span>
          </h1>
        </div>
        <p>{game.description}</p>
      </div>
      <div className="feature-chips">
        {game.features.map((feature) => (
          <span key={feature}>{feature}</span>
        ))}
      </div>
      <GamePlayer
        game={game.id}
        name={game.name}
        gameUrl={process.env.NEXT_PUBLIC_DEMO_GAME_URL || 'http://127.0.0.1:5174/'}
      />
      <div className="game-overview">
        <div>
          <p className="eyebrow">Simple to start</p>
          <h2>
            A moment to learn.
            <br />A world to explore.
          </h2>
        </div>
        <div>
          <h3>How to play</h3>
          <p>{game.instructions}</p>
          <p className="muted">
            Find the full rules and payout information in the game’s info menu.
          </p>
        </div>
      </div>
      {game.id === 'tumble' && (
        <section className="season-collection">
          <p className="eyebrow">A game for every season</p>
          <div>
            {themes.map((theme) => (
              <article key={theme.key}>
                <img
                  src={`/images/${theme.key}.webp`}
                  alt={`${theme.name} landscape`}
                  width="550"
                  height="370"
                  loading="lazy"
                />
                <span>{theme.season}</span>
                <h3>{theme.name}</h3>
              </article>
            ))}
          </div>
        </section>
      )}
      <div className="more-games">
        <h2>Keep exploring.</h2>
        <div>
          {games
            .filter((other) => other.id !== game.id)
            .map((other) => (
              <Link key={other.id} href={`/games/${other.id}`}>
                <span>
                  <small>{other.category}</small>
                  {other.name}
                </span>
                <ArrowUpRight size={22} />
              </Link>
            ))}
        </div>
      </div>
    </article>
  );
}
