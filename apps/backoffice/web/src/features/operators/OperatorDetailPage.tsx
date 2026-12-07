'use client';

import Link from 'next/link';
import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import { Empty, Failure, Loading } from '../../components/Feedback';
import { PageHeading } from '../../components/PageHeading';
import { Status } from '../../components/Status';
import { Table } from '../../components/table/Table';
import { readOffers, readOperators } from '../../lib/api';
import { gameName } from '../../lib/format';
import { scopedHref } from '../../lib/query';
import { useResource } from '../../lib/useResource';
import { PublishOffer } from '../offers/PublishOffer';
import { useCan } from '../staff/access';

export function OperatorDetailPage({ id }: { id: string }) {
  const directory = useResource('/operators', readOperators);
  const operator = directory.data?.find((item) => item.id === id);
  const offers = useResource(operator ? `/operators/${id}/offers` : null, readOffers);
  const canManageOffers = useCan('games.manage');

  if (directory.loading) return <Loading />;
  if (directory.error) return <Failure message={directory.error} retry={directory.retry} />;
  if (!operator) return <Failure message="Operator not found." />;

  return (
    <>
      <Link className="back-link" href="/operators">
        <ArrowLeft size={16} aria-hidden="true" />
        Operators
      </Link>
      <PageHeading title={operator.key}>
        <Link className="button primary" href={`/rounds?operator=${id}`}>
          View rounds
          <ArrowUpRight size={17} aria-hidden="true" />
        </Link>
      </PageHeading>
      <dl className="detail-fields">
        <div>
          <dt>Operator ID</dt>
          <dd>
            <code>{operator.id}</code>
          </dd>
        </div>
        <div>
          <dt>Wallet</dt>
          <dd>{operator.seamlessWallet ? 'Seamless' : 'RGS sandbox'}</dd>
        </div>
        <div>
          <dt>API authentication</dt>
          <dd>Bearer API key</dd>
        </div>
        <div>
          <dt>Enabled offers</dt>
          <dd>
            {offers.data?.offers.filter((offer) => offer.enabled).length ?? operator.enabledOffers}
          </dd>
        </div>
      </dl>
      <div className="section-tools record-section" aria-label="Operator tools">
        <Link className="button secondary" href={scopedHref('/players', { operator: id })}>
          Players
        </Link>
        <Link className="button secondary" href={scopedHref('/transactions', { operator: id })}>
          Transactions
        </Link>
        <Link className="button secondary" href={scopedHref('/promotions', { operator: id })}>
          Promotions
        </Link>
        <Link className="button secondary" href={scopedHref('/limits', { operator: id })}>
          Limits
        </Link>
        <Link className="button secondary" href={scopedHref('/activity', { operator: id })}>
          Audit log
        </Link>
      </div>
      <section className="record-section" aria-labelledby="offer-title">
        <div className="record-heading">
          <h2 id="offer-title">Offers</h2>
          <div className="section-tools">
            <Link className="button secondary" href={scopedHref('/offers', { operator: id })}>
              Manage offers
            </Link>
            {canManageOffers && (
              <PublishOffer
                operator={operator.id}
                operatorName={operator.key}
                refresh={offers.retry}
              />
            )}
          </div>
        </div>
        {offers.loading && <Loading />}
        {offers.error && <Failure message={offers.error} retry={offers.retry} />}
        {offers.data &&
          (offers.data.offers.length ? (
            <Table headings={['Offer', 'Game', 'Revision', 'Currency', 'Status']}>
              {offers.data.offers.map((offer) => (
                <tr key={offer.key}>
                  <td>
                    <strong>{offer.title}</strong>
                    <small>{offer.key}</small>
                  </td>
                  <td>{gameName(offer.game)}</td>
                  <td className="numeric">{offer.revision}</td>
                  <td>{offer.currency}</td>
                  <td>
                    <Status value={offer.enabled ? 'enabled' : 'disabled'} />
                  </td>
                </tr>
              ))}
            </Table>
          ) : (
            <Empty>No offers have been published for this operator.</Empty>
          ))}
      </section>
    </>
  );
}
