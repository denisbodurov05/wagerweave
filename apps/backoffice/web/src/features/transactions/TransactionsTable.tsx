'use client';

import Link from 'next/link';
import { Empty, Failure, Loading } from '../../components/Feedback';
import { Status } from '../../components/Status';
import { Pagination } from '../../components/table/Pagination';
import { Table } from '../../components/table/Table';
import { recordedAt, usd } from '../../lib/format';
import { useCursor } from '../../lib/useCursor';
import { useResource } from '../../lib/useResource';
import { readTransactions } from './api';

export function TransactionsTable({
  operator,
  player,
  roundId,
}: {
  operator: string;
  player: string;
  roundId: string;
}) {
  const cursor = useCursor();
  const query = new URLSearchParams({ playerReference: player, before: cursor.cursor });
  if (roundId) query.set('roundId', roundId);
  const result = useResource(`/operators/${operator}/transactions?${query}`, readTransactions);
  const next = result.data?.cursor;

  return (
    <section className="record-section" aria-label="Wallet transactions">
      {result.loading && <Loading />}
      {result.error && <Failure message={result.error} retry={result.retry} />}
      {result.data &&
        (result.data.rows.length ? (
          <Table
            headings={[
              'Type',
              'Player',
              'Amount',
              'Balance after',
              'State',
              'Round / reference',
              'Recorded',
            ]}
          >
            {result.data.rows.map((entry) => (
              <tr key={entry.reference}>
                <td>
                  <Status value={entry.kind} />
                </td>
                <td>{entry.playerReference}</td>
                <td className="numeric">{usd(entry.amountMinor)}</td>
                <td className="numeric">
                  {entry.balanceAfterMinor === null ? '—' : usd(entry.balanceAfterMinor)}
                </td>
                <td>
                  <Status value={entry.state} />
                </td>
                <td>
                  {entry.roundId ? (
                    <Link className="record-link" href={`/rounds/${entry.roundId}`}>
                      <code>{entry.reference}</code>
                    </Link>
                  ) : (
                    <code>{entry.reference}</code>
                  )}
                </td>
                <td>{recordedAt(entry.createdAt)}</td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No wallet transactions for this filter.</Empty>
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
