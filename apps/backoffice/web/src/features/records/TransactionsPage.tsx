'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { Empty, Failure, Loading } from '../../components/Feedback';
import { OperatorScope } from '../../components/OperatorScope';
import { PageHeading, Pagination, Status, Table } from '../../components/Records';
import { read } from '../../lib/api';
import { recordedAt, usd } from '../../lib/format';
import { useCursor } from '../../lib/useCursor';
import { useResource } from '../../lib/useResource';

interface WalletTransaction {
  reference: string;
  playerReference: string;
  roundId: string | null;
  kind: string;
  amountMinor: string;
  balanceAfterMinor: string | null;
  state: string;
  createdAt: string;
}

const readTransactions = read<{ rows: WalletTransaction[]; cursor: string }>;

export function TransactionsPage({
  operator,
  playerReference,
}: {
  operator: string;
  playerReference: string;
}) {
  const [player, setPlayer] = useState(playerReference);
  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPlayer(String(new FormData(event.currentTarget).get('player')).trim());
  }
  return (
    <>
      <PageHeading title="Transactions" />
      <OperatorScope
        initialOperator={operator}
        filters={
          <form className="filters" onSubmit={apply}>
            <label>
              Player reference
              <input
                name="player"
                placeholder="Exact player reference"
                maxLength={128}
                defaultValue={playerReference}
              />
            </label>
            <button type="submit" className="button secondary">
              Apply filter
            </button>
          </form>
        }
      >
        {(selected) => (
          <TransactionResults
            key={`${selected.id}:${player}`}
            operator={selected.id}
            player={player}
          />
        )}
      </OperatorScope>
    </>
  );
}

function TransactionResults({ operator, player }: { operator: string; player: string }) {
  const cursor = useCursor();
  const query = new URLSearchParams({ playerReference: player, before: cursor.cursor });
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
