'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Empty, Failure, Loading } from '../../components/Feedback';
import { GameFilter } from '../../components/GameFilter';
import { OperatorScope } from '../../components/OperatorScope';
import { PageHeading, Pagination, Table } from '../../components/Records';
import type { Operator } from '../../lib/api';
import { gameName, recordedAt, usd } from '../../lib/format';
import { playableGame } from '../../lib/games';
import { scopedHref } from '../../lib/query';
import { useCursor } from '../../lib/useCursor';
import { useResource } from '../../lib/useResource';
import { useCan } from '../staff/access';
import { grantListPath, readGrants } from './api';
import { PromotionForm } from './PromotionForm';

export function PromotionsPage({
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
      <PageHeading title="Promotions" />
      <OperatorScope
        initialOperator={operator}
        filters={<GameFilter value={filter} onValueChange={setFilter} />}
      >
        {(selected) => (
          <PromotionWorkspace
            key={`${selected.id}:${filter}`}
            operator={selected}
            game={filter}
            player={playerReference}
          />
        )}
      </OperatorScope>
    </>
  );
}

function PromotionWorkspace({
  operator,
  game,
  player,
}: {
  operator: Operator;
  game: string;
  player: string;
}) {
  const canGrant = useCan('promotions.manage');
  const [version, setVersion] = useState(0);
  return (
    <>
      {canGrant && (
        <section className="record-section">
          {operator.seamlessWallet ? (
            <Empty>This operator manages promotional balances through its own wallet.</Empty>
          ) : (
            <PromotionForm
              operator={operator.id}
              initialGame={game}
              initialPlayer={player}
              refresh={() => setVersion((value) => value + 1)}
            />
          )}
        </section>
      )}
      <GrantHistory key={version} operator={operator.id} game={game} />
    </>
  );
}

function GrantHistory({ operator, game }: { operator: string; game: string }) {
  const cursor = useCursor();
  const result = useResource(grantListPath(operator, game, cursor.cursor), readGrants);
  const next = result.data?.nextBefore;

  return (
    <section className="record-section" aria-labelledby="grant-history">
      <h2 id="grant-history">Promotion history</h2>
      {result.loading && <Loading />}
      {result.error && <Failure message={result.error} retry={result.retry} />}
      {result.data &&
        (result.data.grants.length ? (
          <Table headings={['Promotion', 'Player', 'Game', 'Amount', 'Balance after', 'Recorded']}>
            {result.data.grants.map((grant) => (
              <tr key={grant.id}>
                <td>
                  <strong>{grant.label}</strong>
                  <small>{grant.createdBy}</small>
                </td>
                <td>
                  <Link
                    className="record-link"
                    href={scopedHref('/transactions', {
                      operator,
                      playerReference: grant.playerReference,
                    })}
                  >
                    {grant.playerReference}
                  </Link>
                </td>
                <td>{grant.game ? gameName(grant.game) : 'All games'}</td>
                <td className="numeric">{usd(grant.amountMinor)}</td>
                <td className="numeric">{usd(grant.balanceAfterMinor)}</td>
                <td>{recordedAt(grant.createdAt)}</td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No credit grants for this filter.</Empty>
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
