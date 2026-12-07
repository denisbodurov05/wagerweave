'use client';

import { Pencil } from 'lucide-react';
import { useState } from 'react';
import { Empty, Failure, Loading } from '../../components/Feedback';
import { GameFilter } from '../../components/GameFilter';
import { OperatorScope } from '../../components/OperatorScope';
import { PageHeading } from '../../components/PageHeading';
import { Status } from '../../components/Status';
import { Table } from '../../components/table/Table';
import { RowAction } from '../../components/RowAction';
import { gameName, recordedAt, usd } from '../../lib/format';
import { playableGame } from '../../lib/games';
import { useResource } from '../../lib/useResource';
import { useCan } from '../staff/access';
import { limitListPath, readLimits, type LimitRule } from './api';
import { LimitForm } from './LimitForm';

export function LimitsPage({
  operator,
  game,
  playerReference,
}: {
  operator: string;
  game: string;
  playerReference: string;
}) {
  const [filter, setFilter] = useState(playableGame(game)?.id ?? '');
  return (
    <>
      <PageHeading title="Limits" />
      <OperatorScope
        initialOperator={operator}
        filters={<GameFilter value={filter} onValueChange={setFilter} />}
      >
        {(selected) => (
          <LimitWorkspace
            key={`${selected.id}:${filter}`}
            operator={selected.id}
            game={filter}
            player={playerReference}
          />
        )}
      </OperatorScope>
    </>
  );
}

function LimitWorkspace({
  operator,
  game,
  player,
}: {
  operator: string;
  game: string;
  player: string;
}) {
  const canManage = useCan('limits.manage');
  const [editing, setEditing] = useState<LimitRule>();
  const result = useResource(limitListPath(operator, game, player), readLimits);

  return (
    <>
      {canManage && (
        <section className="record-section">
          <LimitForm
            key={editing?.id ?? 'new'}
            operator={operator}
            game={game}
            player={player}
            rule={editing}
            refresh={result.retry}
            reset={() => setEditing(undefined)}
          />
        </section>
      )}
      <section className="record-section" aria-labelledby="limit-list">
        <h2 id="limit-list">Limit rules</h2>
        {result.loading && <Loading />}
        {result.error && <Failure message={result.error} retry={result.retry} />}
        {result.data &&
          (result.data.length ? (
            <Table
              headings={[
                'Game',
                'Player',
                'Rule',
                'Status',
                'Reason',
                'Updated',
                ...(canManage ? ['Edit'] : []),
              ]}
            >
              {result.data.map((rule) => (
                <tr key={rule.id}>
                  <td>{rule.game ? gameName(rule.game) : 'All games'}</td>
                  <td>{rule.playerReference || 'All players'}</td>
                  <td>
                    {rule.blocked ? 'Block play' : 'Wager cap'}
                    {rule.maxWagerMinor && <small>{usd(rule.maxWagerMinor)}</small>}
                  </td>
                  <td>
                    <Status value={rule.enabled ? 'enabled' : 'disabled'} />
                  </td>
                  <td>{rule.reason}</td>
                  <td>
                    {recordedAt(rule.updatedAt)}
                    <small>{rule.updatedBy}</small>
                  </td>
                  {canManage && (
                    <td>
                      <RowAction
                        label="Edit limit"
                        icon={Pencil}
                        onClick={() => {
                          setEditing(rule);
                          document
                            .getElementById('limit-form')
                            ?.scrollIntoView({ block: 'center' });
                        }}
                      />
                    </td>
                  )}
                </tr>
              ))}
            </Table>
          ) : (
            <Empty>No limit rules for this filter.</Empty>
          ))}
      </section>
    </>
  );
}
