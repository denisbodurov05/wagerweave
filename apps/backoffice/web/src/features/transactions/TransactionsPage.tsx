'use client';

import { useState, type FormEvent } from 'react';
import { OperatorScope } from '../../components/OperatorScope';
import { PageHeading } from '../../components/PageHeading';
import { TransactionsTable } from './TransactionsTable';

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
          <TransactionsTable
            key={`${selected.id}:${player}`}
            operator={selected.id}
            player={player}
          />
        )}
      </OperatorScope>
    </>
  );
}
