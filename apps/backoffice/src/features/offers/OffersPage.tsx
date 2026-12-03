'use client';

import { useState } from 'react';
import type { Offer } from '@wagerweave/contracts/rgs';
import { ActionFeedback } from '../../components/ActionFeedback';
import { Empty, Failure, Loading } from '../../components/Feedback';
import { OperatorScope } from '../../components/OperatorScope';
import { PageHeading, Status, Table } from '../../components/Records';
import { readOffers, write } from '../../lib/api';
import { gameName } from '../../lib/format';
import { playableGame, playableGames } from '../../lib/games';
import { useCan } from '../../lib/staff';
import { useAction } from '../../lib/useAction';
import { useResource } from '../../lib/useResource';
import { OfferForm } from './OfferForm';
import { OfferMath } from './OfferMath';

export function OffersPage({
  initialOperator,
  initialGame,
}: {
  initialOperator?: string;
  initialGame?: string;
}) {
  const [game, setGame] = useState(playableGame(initialGame)?.id ?? '');
  return (
    <>
      <PageHeading title="Offers">
        <label>
          Game
          <select value={game} onChange={(event) => setGame(event.currentTarget.value)}>
            <option value="">All games</option>
            {playableGames.map((item) => (
              <option value={item.id} key={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
      </PageHeading>
      <OperatorScope initialOperator={initialOperator}>
        {(operator) => <OfferList key={`${operator.id}:${game}`} id={operator.id} game={game} />}
      </OperatorScope>
    </>
  );
}

function OfferList({ id, game }: { id: string; game: string }) {
  const canManage = useCan('games.manage');
  const path = `/operators/${id}/offers`;
  const result = useResource(`${path}?game=${game}`, readOffers);
  const action = useAction();

  function toggle(offer: Offer) {
    void action.run(async () => {
      await write(`${path}/${encodeURIComponent(offer.key)}`, { enabled: !offer.enabled }, 'PUT');
      result.retry();
      return `${offer.title} ${offer.enabled ? 'disabled' : 'enabled'}.`;
    });
  }

  return (
    <>
      {canManage && <OfferForm operator={id} initialGame={game} refresh={result.retry} />}
      <section className="record-section" aria-label="Operator offers">
        <ActionFeedback error={action.error} message={action.message} />
        {result.loading && <Loading />}
        {result.error && <Failure message={result.error} retry={result.retry} />}
        {result.data &&
          (result.data.offers.length ? (
            <Table
              headings={[
                'Offer',
                'Game',
                'Skin',
                'Revision',
                'Math',
                'Status',
                ...(canManage ? ['Availability'] : []),
              ]}
            >
              {result.data.offers.map((offer) => (
                <tr key={offer.key}>
                  <td>
                    <strong>{offer.title}</strong>
                    <small>{offer.key}</small>
                  </td>
                  <td>{gameName(offer.game)}</td>
                  <td>
                    {offer.skin}
                    <small>{offer.skinVersion}</small>
                  </td>
                  <td>{offer.revision}</td>
                  <td>
                    <OfferMath offer={offer} />
                  </td>
                  <td>
                    <Status value={offer.enabled ? 'enabled' : 'disabled'} />
                  </td>
                  {canManage && (
                    <td>
                      <button
                        type="button"
                        className="button secondary"
                        disabled={action.working}
                        onClick={() => toggle(offer)}
                      >
                        {offer.enabled ? 'Disable' : 'Enable'}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </Table>
          ) : (
            <Empty>No offers for this operator and game.</Empty>
          ))}
      </section>
    </>
  );
}
