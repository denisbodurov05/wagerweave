'use client';

import { useState } from 'react';
import { Empty, Failure, Loading } from '../../components/Feedback';
import { OperatorScope } from '../../components/OperatorScope';
import { PageHeading, Status, Table } from '../../components/Records';
import { read } from '../../lib/api';
import { gameName, recordedAt, usd } from '../../lib/format';
import { playableGame, playableGames } from '../../lib/games';
import { useCan } from '../../lib/staff';
import { useResource } from '../../lib/useResource';
import { LimitForm, type LimitRule } from './LimitForm';

const readLimits = read<LimitRule[]>;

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
      <PageHeading title="Limits">
        <label>
          Game filter
          <select value={filter} onChange={(event) => setFilter(event.currentTarget.value)}>
            <option value="">All games</option>
            {playableGames.map((item) => (
              <option value={item.id} key={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
      </PageHeading>
      <OperatorScope initialOperator={operator}>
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
  const query = new URLSearchParams({ game, playerReference: player });
  const result = useResource(`/operators/${operator}/limits?${query}`, readLimits);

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
                      <button
                        className="button secondary"
                        type="button"
                        onClick={() => {
                          setEditing(rule);
                          document
                            .getElementById('limit-form')
                            ?.scrollIntoView({ block: 'center' });
                        }}
                      >
                        Edit
                      </button>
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
