'use client';

import { Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Failure, Loading } from '../../components/Feedback';
import { GameFilter } from '../../components/GameFilter';
import { OperatorScope } from '../../components/OperatorScope';
import { PageHeading, Pagination } from '../../components/Records';
import { readRounds } from '../../lib/api';
import { playableGame } from '../../lib/games';
import { useCursor } from '../../lib/useCursor';
import { useResource } from '../../lib/useResource';
import { RoundTable } from './RoundTable';

const roundIdPattern =
  '[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}';

export function RoundsPage({
  initialOperator,
  initialGame,
  initialPlayer,
}: {
  initialOperator?: string;
  initialGame?: string;
  initialPlayer?: string;
}) {
  const router = useRouter();
  const [filters, setFilters] = useState({
    game: playableGame(initialGame)?.id ?? '',
    playerReference: initialPlayer ?? '',
  });

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setFilters({
      game: String(values.get('game')),
      playerReference: String(values.get('playerReference')).trim(),
    });
  }

  function openRound(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get('roundId')).trim();
    if (new RegExp(`^${roundIdPattern}$`).test(value)) router.push(`/rounds/${value}`);
  }

  return (
    <>
      <PageHeading title="Rounds">
        <form className="lookup" onSubmit={openRound} aria-label="Open a round by ID">
          <input
            aria-label="Round ID"
            name="roundId"
            placeholder="Round UUID"
            pattern={roundIdPattern}
            required
          />
          <button className="button primary" type="submit">
            <Search size={17} aria-hidden="true" />
            Open round
          </button>
        </form>
      </PageHeading>
      <OperatorScope
        initialOperator={initialOperator}
        filters={
          <form className="filters round-filters" aria-label="Round filters" onSubmit={apply}>
            <GameFilter name="game" defaultValue={filters.game} />
            <label>
              Player reference
              <input
                name="playerReference"
                maxLength={128}
                placeholder="Exact reference"
                defaultValue={filters.playerReference}
              />
            </label>
            <button type="submit" className="button secondary">
              Apply filters
            </button>
          </form>
        }
      >
        {(selected) => (
          <RoundResults
            key={`${selected.id}:${JSON.stringify(filters)}`}
            operator={selected.id}
            filters={filters}
          />
        )}
      </OperatorScope>
    </>
  );
}

function RoundResults({
  operator,
  filters,
}: {
  operator: string;
  filters: { game: string; playerReference: string };
}) {
  const cursor = useCursor();
  const query = new URLSearchParams({ ...filters, before: cursor.cursor });
  const results = useResource(`/operators/${operator}/rounds?${query}`, readRounds);

  if (results.loading) return <Loading />;
  if (results.error) return <Failure message={results.error} retry={results.retry} />;
  if (!results.data) return null;
  const next = results.data.nextBeforeRoundId;
  return (
    <>
      <RoundTable rounds={results.data.rounds} />
      <Pagination
        page={cursor.page}
        previous={cursor.previous}
        next={next ? () => cursor.next(next) : undefined}
      />
    </>
  );
}
