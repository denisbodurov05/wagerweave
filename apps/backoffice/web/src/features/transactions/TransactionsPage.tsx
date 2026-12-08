'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { OperatorScope } from '../../components/OperatorScope';
import { PageHeading } from '../../components/PageHeading';
import { TransactionsTable } from './TransactionsTable';

export function TransactionsPage({
  operator,
  playerReference,
  roundId,
}: {
  operator: string;
  playerReference: string;
  roundId: string;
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
        submit={{ label: 'Apply filter', onSubmit: apply }}
        filters={
          <label>
            Player reference
            <input
              name="player"
              placeholder="Exact player reference"
              maxLength={128}
              defaultValue={playerReference}
            />
          </label>
        }
      >
        {(selected) => (
          <>
            {roundId && (
              <p className="round-id">
                Round <code>{roundId}</code>{' '}
                <Link
                  className="record-link"
                  href={`/transactions?${new URLSearchParams({ operator: selected.id, playerReference: player })}`}
                >
                  Clear round filter
                </Link>
              </p>
            )}
            <TransactionsTable
              key={`${selected.id}:${player}:${roundId}`}
              operator={selected.id}
              player={player}
              roundId={roundId}
            />
          </>
        )}
      </OperatorScope>
    </>
  );
}
