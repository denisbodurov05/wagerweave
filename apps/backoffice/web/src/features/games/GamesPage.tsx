'use client';

import '@wagerweave/cards-frontend/table-surface.css';
import { WheelArt } from '@wagerweave/wheel-frontend/art';
import { Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { Empty, Failure, Loading } from '../../components/Feedback';
import { PageHeading } from '../../components/PageHeading';
import { Status } from '../../components/Status';
import { recordedAt } from '../../lib/format';
import { gameSections, playableGames, type Game, type GameSection } from '../../lib/games';
import { useResource } from '../../lib/useResource';
import { useCan } from '../staff/access';
import { readPlans } from './api';
import { GameDetails } from './GameDetails';
import { PlanGame } from './PlanGame';

export function GamesPage({
  section,
  initialGame,
}: {
  section?: GameSection;
  initialGame?: string;
}) {
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState(initialGame);
  const [planning, setPlanning] = useState(false);
  const canPlan = useCan('games.manage');
  const plans = useResource('/planned-games', readPlans);
  const plannedGames: Game[] = (plans.data ?? []).map((game) => ({
    id: game.key,
    name: game.title,
    type: game.family,
    facts:
      game.createdBy === 'system'
        ? []
        : [
            ['Added by', game.createdBy],
            ['Added', recordedAt(game.createdAt)],
          ],
  }));
  const allGames = [...playableGames, ...plannedGames];
  const missingGame = initialGame && !allGames.some((game) => game.id === initialGame);
  const scope =
    section === 'planned'
      ? plannedGames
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
            {game.artwork === 'card-table' ? (
              <span className="game-card-table-art" data-card-table={game.id} aria-hidden="true">
                {game.id === 'hilo' ? '♦' : '♠'}
              </span>
            ) : game.artwork === 'wheel' ? (
              <WheelArt branded />
            ) : game.artwork ? (
              <img src={`/games-art/${game.artwork}.webp`} alt="" loading="lazy" />
            ) : null}
            <span className="game-card-caption">
              <strong>{game.name}</strong>
              <span className="game-card-meta">
                <small>{game.type}</small>
                {!game.artwork && <Status value="planned" />}
              </span>
            </span>
          </button>
        ))}
      </div>
    );
  }

  return (
    <>
      <PageHeading title={section ? gameSections[section] : 'All Games'} />
      <div className="game-toolbar">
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
        {section === 'planned' && canPlan && (
          <button
            type="button"
            className="button primary"
            onClick={(event) => {
              event.currentTarget.focus({ preventScroll: true });
              setPlanning(true);
            }}
          >
            <Plus size={17} aria-hidden="true" />
            Add planned game
          </button>
        )}
      </div>
      {planning && (
        <PlanGame
          onDismiss={() => setPlanning(false)}
          onSaved={(game) => {
            setPlanning(false);
            setSearch('');
            setSelectedId(game.key);
            plans.retry();
          }}
        />
      )}
      {plans.error && <Failure message={plans.error} retry={plans.retry} />}
      {missingGame ? (
        plans.loading ? (
          <Loading />
        ) : (
          !plans.error && <Empty>Game not found.</Empty>
        )
      ) : selected ? (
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
      ) : plans.loading ? (
        <Loading />
      ) : (
        !plans.error && <Empty>No games match this search.</Empty>
      )}
    </>
  );
}
