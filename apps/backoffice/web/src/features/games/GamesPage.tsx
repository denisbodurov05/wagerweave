'use client';

import { Search } from 'lucide-react';
import { useState } from 'react';
import { Empty } from '../../components/Feedback';
import { PageHeading } from '../../components/Records';
import { allGames, gameSections, type GameSection } from '../../lib/games';
import { GameDetails } from './GameDetails';

export function GamesPage({
  section,
  initialGame,
}: {
  section?: GameSection;
  initialGame?: string;
}) {
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState(initialGame);
  const scope =
    section === 'planned'
      ? allGames.filter((game) => !game.artwork)
      : allGames.filter((game) => !section || game.type.toLowerCase() === section);
  const query = search.trim().toLowerCase();
  const visible = scope.filter((game) =>
    [game.name, game.id, game.type].some((value) => value.toLowerCase().includes(query)),
  );
  const selected = visible.find((game) => game.id === selectedId) ?? visible[0];
  const playable = visible.filter((game) => game.artwork);
  const planned = visible.filter((game) => !game.artwork);

  function cards(games: typeof visible) {
    return (
      <div className="game-grid">
        {games.map((game) => (
          <button
            key={game.id}
            type="button"
            className={game.artwork ? 'game-card' : 'game-card planned-card'}
            aria-pressed={game.id === selected?.id}
            onClick={() => setSelectedId(game.id)}
          >
            {game.artwork && <img src={`/games-art/${game.artwork}.webp`} alt="" loading="lazy" />}
            <span className="game-card-caption">
              <strong>{game.name}</strong>
              <small>{game.type}</small>
            </span>
          </button>
        ))}
      </div>
    );
  }

  return (
    <>
      <PageHeading title={section ? gameSections[section] : 'All Games'}>
        <label className="game-search">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            aria-label="Search games"
            placeholder="Search games"
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
        </label>
      </PageHeading>
      {selected ? (
        <div className="game-library">
          <div>
            {!!playable.length && cards(playable)}
            {!!planned.length && (
              <section className={playable.length ? 'record-section' : undefined}>
                {section !== 'planned' && <h2>Planned games</h2>}
                {cards(planned)}
              </section>
            )}
          </div>
          <GameDetails key={selected.id} game={selected} />
        </div>
      ) : (
        <Empty>No games match this search.</Empty>
      )}
    </>
  );
}
