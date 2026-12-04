'use client';

import { useState } from 'react';
import { gameHref, games, slots } from '../data/games';
import { GameCard } from './GameCard';

const filters = [
  { id: 'all', label: 'All games' },
  { id: 'slots', label: 'Slots' },
  { id: 'arcade', label: 'Arcade' },
  { id: 'table', label: 'Table games' },
] as const;
type Filter = (typeof filters)[number]['id'];

export function GameCollection() {
  const [filter, setFilter] = useState<Filter>('all');
  const visibleGames =
    filter === 'slots' ? slots : games.filter((game) => filter === 'all' || game.family === filter);

  return (
    <section
      className="collection-section shell"
      id="collection"
      aria-labelledby="collection-title"
    >
      <h1 id="collection-title">Our games</h1>
      <p>Explore our free demos.</p>
      <div className="game-filters" role="group" aria-label="Filter games">
        {filters.map(({ id, label }) => (
          <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="games-grid">
        {visibleGames.map((game) => (
          <GameCard key={gameHref(game)} game={game} />
        ))}
      </div>
    </section>
  );
}
