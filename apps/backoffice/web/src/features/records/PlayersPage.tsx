'use client';

import { CirclePlay, Gift, LogOut, ReceiptText, Search, Shield } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ActionFeedback } from '../../components/ActionFeedback';
import { Empty, Failure, Loading } from '../../components/Feedback';
import { ConfirmAction } from '../../components/Modal';
import { OperatorScope } from '../../components/OperatorScope';
import { PageHeading, Pagination, Table } from '../../components/Records';
import { RowAction } from '../../components/RowAction';
import { read, write } from '../../lib/api';
import { recordedAt, usd } from '../../lib/format';
import { scopedHref } from '../../lib/query';
import { useCan } from '../staff/access';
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
  const [search, setSearch] = useState('');
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setSearch(String(data.get('search')).trim());
  }

  return (
    <>
      <PageHeading title="Players" />
      <OperatorScope
        initialOperator={operator}
        filters={
          <form className="filters" onSubmit={submit}>
            <label>
              Player reference
              <input type="search" name="search" maxLength={128} placeholder="Search reference" />
            </label>
            <button className="button secondary" type="submit">
              <Search size={16} aria-hidden="true" />
              Search
            </button>
          </form>
        }
      >
        {(selected) => (
          <PlayerResults key={`${selected.id}:${search}`} operator={selected.id} search={search} />
        )}
      </OperatorScope>
    </>
  );
}

function PlayerResults({ operator, search }: { operator: string; search: string }) {
  const cursor = useCursor();
  const canRevoke = useCan('operators.manage');
  const action = useAction();
  const [revoking, setRevoking] = useState<string>();
  const query = new URLSearchParams({ search, after: cursor.cursor });
  const result = useResource(`/operators/${operator}/players?${query}`, readPlayers);
  const next = result.data?.cursor;

  function revoke(playerReference: string) {
    setRevoking(undefined);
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
      {revoking && (
        <ConfirmAction
          title="Revoke player sessions?"
          description={
            <>
              Active sessions and unused launch links for <strong>{revoking}</strong> will expire.
              The player will need a fresh launch link.
            </>
          }
          action="Revoke sessions"
          onDismiss={() => setRevoking(undefined)}
          onConfirm={() => revoke(revoking)}
        />
      )}
      {result.loading && <Loading />}
      {result.error && <Failure message={result.error} retry={result.retry} />}
      {result.data &&
        (result.data.rows.length ? (
          <Table headings={['Player reference', 'Wallet balance', 'Last round', 'Actions']}>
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
                      <RowAction
                        label="Rounds"
                        context={player.reference}
                        icon={CirclePlay}
                        href={scopedHref('/rounds', scope)}
                      />
                      <RowAction
                        label="Transactions"
                        context={player.reference}
                        icon={ReceiptText}
                        href={scopedHref('/transactions', scope)}
                      />
                      <RowAction
                        label="Promotions"
                        context={player.reference}
                        icon={Gift}
                        href={scopedHref('/promotions', scope)}
                      />
                      <RowAction
                        label="Limits"
                        context={player.reference}
                        icon={Shield}
                        href={scopedHref('/limits', scope)}
                      />
                      {canRevoke && (
                        <RowAction
                          label="Revoke sessions"
                          context={player.reference}
                          icon={LogOut}
                          danger
                          disabled={action.working}
                          onClick={() => setRevoking(player.reference)}
                        />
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
