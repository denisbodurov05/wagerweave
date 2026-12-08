'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Failure, Loading } from '../../components/Feedback';
import { PageHeading } from '../../components/PageHeading';
import { Status } from '../../components/Status';
import { readRound } from '../../lib/api';
import { gameName, money, roundStatus, time } from '../../lib/format';
import { useResource } from '../../lib/useResource';
import { RoundReplay } from './replay/RoundReplay';
import { WalletEntries } from './WalletEntries';

export function RoundDetailPage({ id }: { id: string }) {
  const result = useResource(`/rounds/${encodeURIComponent(id)}`, readRound);
  if (result.loading) return <Loading />;
  if (result.error) return <Failure message={result.error} retry={result.retry} />;
  const round = result.data?.detail.round;
  const summary = round?.summary;
  if (!result.data || !round || !summary) return <Failure message="This round is unavailable." />;

  const { operator, detail } = result.data;
  const transactions = new URLSearchParams({ operator: operator.id, roundId: summary.id });
  return (
    <>
      <Link className="back-link" href={`/rounds?operator=${operator.id}`}>
        <ArrowLeft size={16} aria-hidden="true" />
        Rounds
      </Link>
      <PageHeading title={gameName(summary.game)}>
        <Status value={roundStatus(summary.status)} />
      </PageHeading>
      <p className="round-id">
        <code>{summary.id}</code>
      </p>
      <dl className="detail-fields">
        <div>
          <dt>Operator</dt>
          <dd>
            <Link className="record-link" href={`/operators/${operator.id}`}>
              {operator.key}
            </Link>
          </dd>
        </div>
        <div>
          <dt>Player reference</dt>
          <dd>{detail.playerReference}</dd>
        </div>
        <div>
          <dt>Offer</dt>
          <dd>
            {summary.offerKey} · r{summary.offerRevision}
          </dd>
        </div>
        <div>
          <dt>Wager</dt>
          <dd>{money(summary.wagerMinor, summary.currency)}</dd>
        </div>
        <div>
          <dt>Payout</dt>
          <dd>{money(summary.payoutMinor, summary.currency)}</dd>
        </div>
        <div>
          <dt>Balance after</dt>
          <dd>
            {round.balanceAfterMinor === undefined
              ? '—'
              : money(round.balanceAfterMinor, summary.currency)}
          </dd>
        </div>
        <div>
          <dt>Started</dt>
          <dd>{time(summary.createdAt)}</dd>
        </div>
        <div>
          <dt>Completed</dt>
          <dd>{time(summary.completedAt)}</dd>
        </div>
      </dl>
      <RoundReplay key={id} round={round} />
      <Link className="record-link" href={`/transactions?${transactions}`}>
        View wallet transactions
      </Link>
      <WalletEntries entries={detail.walletEntries} currency={summary.currency} />
    </>
  );
}
