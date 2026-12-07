'use client';

import { Empty, Failure, Loading } from '../../components/Feedback';
import { OperatorScope } from '../../components/OperatorScope';
import { PageHeading } from '../../components/PageHeading';
import { Pagination } from '../../components/table/Pagination';
import { Table } from '../../components/table/Table';
import { readEvents } from '../../lib/api';
import { time } from '../../lib/format';
import { useCursor } from '../../lib/useCursor';
import { useResource } from '../../lib/useResource';

export function ActivityPage({ operator }: { operator: string }) {
  return (
    <>
      <PageHeading title="Audit log" />
      <OperatorScope initialOperator={operator}>
        {(selected) => <Events key={selected.id} operator={selected.id} />}
      </OperatorScope>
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
