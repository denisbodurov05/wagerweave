'use client';

import { useState, type FormEvent } from 'react';
import { OperatorScope } from '../../components/OperatorScope';
import { PageHeading } from '../../components/PageHeading';
import { PlayersTable } from './PlayersTable';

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
        submit={{ label: 'Search', onSubmit: submit }}
        filters={
          <label>
            Player reference
            <input type="search" name="search" maxLength={128} placeholder="Search reference" />
          </label>
        }
      >
        {(selected) => (
          <PlayersTable key={`${selected.id}:${search}`} operator={selected.id} search={search} />
        )}
      </OperatorScope>
    </>
  );
}
