'use client';

import { Building2, CirclePlay, Clock3, Layers3 } from 'lucide-react';
import { Failure, Loading } from '../../components/Feedback';
import { PageHeading } from '../../components/PageHeading';
import { readOperators, readOverview } from '../../lib/api';
import { useResource } from '../../lib/useResource';
import { OperatorTable } from '../operators/OperatorTable';
import { GamePerformance } from './GamePerformance';

const metrics = [
  { label: 'Operators', key: 'operators', icon: Building2 },
  { label: 'Enabled offers', key: 'enabledOffers', icon: Layers3 },
  { label: 'Rounds · last 24h', key: 'roundsLastDay', icon: CirclePlay },
  { label: 'Pending settlement', key: 'pendingRounds', icon: Clock3 },
] as const;

export function OverviewPage() {
  const overview = useResource('/overview', readOverview);
  const operators = useResource('/operators', readOperators);
  return (
    <>
      <PageHeading title="Overview" />
      <section aria-label="Platform metrics">
        {overview.loading && <Loading />}
        {overview.error && <Failure message={overview.error} retry={overview.retry} />}
        {overview.data && (
          <dl className="metrics">
            {metrics.map(({ label, key, icon: Icon }) => (
              <div key={key}>
                <dt>
                  <Icon size={18} aria-hidden="true" />
                  {label}
                </dt>
                <dd>{overview.data?.[key].toLocaleString('en-US')}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>
      <GamePerformance operators={operators.data ?? []} />
      <section className="record-section" aria-labelledby="overview-operators">
        <h2 id="overview-operators">Operators</h2>
        {operators.loading && <Loading />}
        {operators.error && <Failure message={operators.error} retry={operators.retry} />}
        {operators.data && <OperatorTable operators={operators.data} />}
      </section>
    </>
  );
}
