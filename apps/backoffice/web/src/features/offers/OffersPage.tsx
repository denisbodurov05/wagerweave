'use client';

import { CircleOff, CircleCheck } from 'lucide-react';
import { useState } from 'react';
import type { Offer } from '@wagerweave/contracts/rgs';
import { ActionFeedback } from '../../components/ActionFeedback';
import { Empty, Failure, Loading } from '../../components/Feedback';
import { GameFilter } from '../../components/GameFilter';
import { ConfirmAction } from '../../components/Modal';
import { OperatorScope } from '../../components/OperatorScope';
import { PageHeading } from '../../components/PageHeading';
import { Status } from '../../components/Status';
import { Table } from '../../components/table/Table';
import { readOffers, write } from '../../lib/api';
import { gameName } from '../../lib/format';
import { playableGame } from '../../lib/games';
import { useCan } from '../staff/access';
import { useAction } from '../../lib/useAction';
import { useResource } from '../../lib/useResource';
import { OfferMath } from './OfferMath';
import { PublishOffer } from './PublishOffer';

export function OffersPage({
  initialOperator,
  initialGame,
}: {
  initialOperator?: string;
  initialGame?: string;
}) {
  const [game, setGame] = useState(playableGame(initialGame)?.id ?? '');
  const [revision, setRevision] = useState(0);
  const canManage = useCan('games.manage');
  return (
    <>
      <PageHeading title="Offers" />
      <OperatorScope
        initialOperator={initialOperator}
        filters={<GameFilter value={game} onValueChange={setGame} />}
        actions={
          canManage
            ? (operator) => (
                <PublishOffer
                  key={`${operator.id}:${game}`}
                  operator={operator.id}
                  operatorName={operator.key}
                  initialGame={game}
                  refresh={() => setRevision((value) => value + 1)}
                />
              )
            : undefined
        }
      >
        {(operator) => (
          <OfferList key={`${operator.id}:${game}:${revision}`} id={operator.id} game={game} />
        )}
      </OperatorScope>
    </>
  );
}

function OfferList({ id, game }: { id: string; game: string }) {
  const canManage = useCan('games.manage');
  const path = `/operators/${id}/offers`;
  const result = useResource(`${path}?game=${game}`, readOffers);
  const action = useAction();
  const [disabling, setDisabling] = useState<Offer>();

  function toggle(offer: Offer) {
    setDisabling(undefined);
    void action.run(async () => {
      await write(`${path}/${encodeURIComponent(offer.key)}`, { enabled: !offer.enabled }, 'PUT');
      result.retry();
      return `${offer.title} ${offer.enabled ? 'disabled' : 'enabled'}.`;
    });
  }

  return (
    <section aria-label="Operator offers">
      <ActionFeedback error={action.error} message={action.message} />
      {disabling && (
        <ConfirmAction
          title="Disable offer?"
          description={
            <>
              New launches and wagers for <strong>{disabling.title}</strong> will stop. Previously
              accepted rounds can still settle.
            </>
          }
          action="Disable offer"
          onDismiss={() => setDisabling(undefined)}
          onConfirm={() => toggle(disabling)}
        />
      )}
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
                      className={`button compact ${offer.enabled ? 'danger-outline' : 'secondary'}`}
                      aria-label={`${offer.enabled ? 'Disable' : 'Enable'} ${offer.title}`}
                      disabled={action.working}
                      onClick={() => (offer.enabled ? setDisabling(offer) : toggle(offer))}
                    >
                      {offer.enabled ? (
                        <CircleOff size={15} aria-hidden="true" />
                      ) : (
                        <CircleCheck size={15} aria-hidden="true" />
                      )}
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
  );
}
