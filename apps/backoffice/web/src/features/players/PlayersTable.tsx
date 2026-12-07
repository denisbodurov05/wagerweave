'use client';

import { CirclePlay, Gift, LogOut, ReceiptText, Shield } from 'lucide-react';
import { useState } from 'react';
import { ActionFeedback } from '../../components/ActionFeedback';
import { Empty, Failure, Loading } from '../../components/Feedback';
import { ConfirmAction } from '../../components/Modal';
import { RowAction } from '../../components/RowAction';
import { Pagination } from '../../components/table/Pagination';
import { Table } from '../../components/table/Table';
import { recordedAt, usd } from '../../lib/format';
import { scopedHref } from '../../lib/query';
import { useAction } from '../../lib/useAction';
import { useCursor } from '../../lib/useCursor';
import { useResource } from '../../lib/useResource';
import { useCan } from '../staff/access';
import { readPlayers, revokePlayerSessions } from './api';

export function PlayersTable({ operator, search }: { operator: string; search: string }) {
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
      const saved = await revokePlayerSessions(operator, playerReference);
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
