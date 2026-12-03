'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { ActionFeedback } from '../../components/ActionFeedback';
import { Empty, Failure, Loading } from '../../components/Feedback';
import { OperatorScope } from '../../components/OperatorScope';
import { PageHeading, Pagination, Table } from '../../components/Records';
import { read, write } from '../../lib/api';
import { recordedAt, usd } from '../../lib/format';
import { scopedHref } from '../../lib/query';
import { useCan } from '../../lib/staff';
import { useAction } from '../../lib/useAction';
import { useCursor } from '../../lib/useCursor';
import { useResource } from '../../lib/useResource';

interface Player {
  id: string;
  reference: string;
  balanceMinor: string | null;
  lastRoundAt: string | null;
}

const readPlayers = read<{ rows: Player[]; cursor: string }>;

export function PlayersPage({ operator }: { operator: string }) {
  return (
    <>
      <PageHeading title="Players" />
      <OperatorScope initialOperator={operator}>
        {(selected) => <PlayersWorkspace key={selected.id} operator={selected.id} />}
      </OperatorScope>
    </>
  );
}

function PlayersWorkspace({ operator }: { operator: string }) {
  const [search, setSearch] = useState('');
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setSearch(String(data.get('search')).trim());
  }

  return (
    <>
      <form className="filters" onSubmit={submit}>
        <label>
          Player reference
          <input type="search" name="search" maxLength={128} placeholder="Search reference" />
        </label>
        <button className="button secondary" type="submit">
          Search
        </button>
      </form>
      <PlayerResults key={search} operator={operator} search={search} />
    </>
  );
}

function PlayerResults({ operator, search }: { operator: string; search: string }) {
  const cursor = useCursor();
  const canRevoke = useCan('operators.manage');
  const action = useAction();
  const query = new URLSearchParams({ search, after: cursor.cursor });
  const result = useResource(`/operators/${operator}/players?${query}`, readPlayers);
  const next = result.data?.cursor;

  function revoke(playerReference: string) {
    if (!window.confirm(`Revoke game sessions and launch links for ${playerReference}?`)) return;
    void action.run(async () => {
      const saved = await write<{ revokedCount: number }>(
        `/operators/${operator}/players/revoke-sessions`,
        { playerReference },
      );
      return `Revoked ${saved.revokedCount} sessions and launch links.`;
    });
  }

  return (
    <section className="record-section" aria-label="Player results">
      <ActionFeedback error={action.error} message={action.message} />
      {result.loading && <Loading />}
      {result.error && <Failure message={result.error} retry={result.retry} />}
      {result.data &&
        (result.data.rows.length ? (
          <Table headings={['Player reference', 'Wallet balance', 'Last round', 'Tools']}>
            {result.data.rows.map((player) => {
              const scope = { operator, playerReference: player.reference };
              return (
                <tr key={player.id}>
                  <td>
                    <strong>{player.reference}</strong>
                  </td>
                  <td>
                    {player.balanceMinor === null ? 'Operator wallet' : usd(player.balanceMinor)}
                  </td>
                  <td>{player.lastRoundAt ? recordedAt(player.lastRoundAt) : '—'}</td>
                  <td>
                    <div className="row-actions">
                      <Link className="record-link" href={scopedHref('/rounds', scope)}>
                        Rounds
                      </Link>
                      <Link className="record-link" href={scopedHref('/transactions', scope)}>
                        Transactions
                      </Link>
                      <Link className="record-link" href={scopedHref('/promotions', scope)}>
                        Promotions
                      </Link>
                      <Link className="record-link" href={scopedHref('/limits', scope)}>
                        Limits
                      </Link>
                      {canRevoke && (
                        <button
                          className="button secondary"
                          type="button"
                          disabled={action.working}
                          onClick={() => revoke(player.reference)}
                        >
                          Revoke sessions
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </Table>
        ) : (
          <Empty>No players match this search.</Empty>
        ))}
      {result.data && (
        <Pagination
          page={cursor.page}
          previous={cursor.previous}
          next={next ? () => cursor.next(next) : undefined}
        />
      )}
    </section>
  );
}
