'use client';

import { useState } from 'react';
import { Empty, Failure, Loading } from '../../components/Feedback';
import { OperatorPicker } from '../../components/OperatorPicker';
import { PageHeading, Pagination, Table } from '../../components/Records';
import { readEvents, readOperators } from '../../lib/api';
import { time } from '../../lib/format';
import { useCursor } from '../../lib/useCursor';
import { useResource } from '../../lib/useResource';

export function ActivityPage() {
  const directory = useResource('/operators', readOperators);
  const [id, setId] = useState('');
  const operators = directory.data ?? [];
  const selected = operators.find((operator) => operator.id === id) ?? operators[0];

  return (
    <>
      <PageHeading title="Audit log" />
      {directory.loading && <Loading />}
      {directory.error && <Failure message={directory.error} retry={directory.retry} />}
      {directory.data &&
        (selected ? (
          <>
            <OperatorPicker operators={operators} selected={selected.id} onChange={setId} />
            <Events key={selected.id} operator={selected.id} />
          </>
        ) : (
          <Empty>No operators are available.</Empty>
        ))}
    </>
  );
}

function Events({ operator }: { operator: string }) {
  const cursor = useCursor();
  const results = useResource(
    `/operators/${operator}/audit?before=${cursor.cursor || '0'}`,
    readEvents,
  );
  if (results.loading) return <Loading />;
  if (results.error) return <Failure message={results.error} retry={results.retry} />;
  if (!results.data?.events.length) return <Empty>No audit events for this operator.</Empty>;
  const next = results.data.nextBeforeEventId;
  return (
    <section className="record-section">
      <Table headings={['Event', 'Subject', 'Recorded', 'Details']}>
        {results.data.events.map((event) => (
          <tr key={event.id.toString()}>
            <td>
              <strong className="event-name">{event.action.replace(/[._]/g, ' ')}</strong>
            </td>
            <td>
              <code>{event.subjectId}</code>
            </td>
            <td>{time(event.createdAt)}</td>
            <td>
              {event.details ? (
                <details>
                  <summary>Details</summary>
                  <pre>{JSON.stringify(event.details, null, 2)}</pre>
                </details>
              ) : (
                '—'
              )}
            </td>
          </tr>
        ))}
      </Table>
      <Pagination
        page={cursor.page}
        previous={cursor.previous}
        next={next > 0n ? () => cursor.next(next.toString()) : undefined}
      />
    </section>
  );
}
