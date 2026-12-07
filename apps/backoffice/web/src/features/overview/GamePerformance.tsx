import { useState } from 'react';
import { Empty, Failure, Loading } from '../../components/Feedback';
import { GameFilter } from '../../components/GameFilter';
import { OperatorPicker } from '../../components/OperatorPicker';
import { Table } from '../../components/table/Table';
import { SelectField } from '../../components/SelectField';
import type { Operator } from '../../lib/api';
import { usd } from '../../lib/format';
import { useResource } from '../../lib/useResource';
import { PerformanceChart } from './PerformanceChart';
import { dayLabel, observedRtp, readPerformance, rtpLabel, sample } from './performance';

export function GamePerformance({ operators }: { operators: Operator[] }) {
  const [days, setDays] = useState('30');
  const [game, setGame] = useState('');
  const [operator, setOperator] = useState('');
  const query = new URLSearchParams({ days, game, operator });
  const result = useResource(`/overview/performance?${query}`, readPerformance);
  const samples = result.data?.map(sample) ?? [];
  const total = samples.reduce(
    (sum, point) => ({
      rounds: sum.rounds + point.rounds,
      wagered: sum.wagered + point.wagered,
      paid: sum.paid + point.paid,
    }),
    { rounds: 0, wagered: 0n, paid: 0n },
  );
  const periodRtp = observedRtp(total.wagered, total.paid);

  return (
    <section className="record-section performance" aria-labelledby="performance-title">
      <header className="performance-heading">
        <div>
          <h2 id="performance-title">Game performance</h2>
          <p>Settled wagers by day · UTC</p>
        </div>
        <div className="scope-toolbar" role="group" aria-label="Performance filters">
          <SelectField
            label="Period"
            value={days}
            onValueChange={setDays}
            options={[
              { value: '7', label: 'Last 7 days' },
              { value: '30', label: 'Last 30 days' },
              { value: '90', label: 'Last 90 days' },
            ]}
          />
          <OperatorPicker
            operators={operators}
            includeAll
            selected={operator}
            onChange={setOperator}
          />
          <GameFilter value={game} onValueChange={setGame} />
        </div>
      </header>
      {result.loading && <Loading />}
      {result.error && <Failure message={result.error} retry={result.retry} />}
      {result.data &&
        (total.rounds ? (
          <>
            <dl className="performance-metrics" aria-label="Period totals">
              <div>
                <dt>Observed RTP</dt>
                <dd>{rtpLabel(periodRtp)}</dd>
              </div>
              <div>
                <dt>Settled rounds</dt>
                <dd>{total.rounds.toLocaleString('en-GB')}</dd>
              </div>
              <div>
                <dt>Stake</dt>
                <dd>{usd(total.wagered)}</dd>
              </div>
              <div>
                <dt>Payout</dt>
                <dd>{usd(total.paid)}</dd>
              </div>
            </dl>
            <div className="performance-charts">
              <PerformanceChart key={query.toString() + ':rtp'} metric="rtp" samples={samples} />
              <PerformanceChart
                key={query.toString() + ':volume'}
                metric="volume"
                samples={samples}
              />
            </div>
            <details className="performance-details">
              <summary>Daily data</summary>
              <Table headings={['Date (UTC)', 'Settled rounds', 'Stake', 'Payout', 'Observed RTP']}>
                {samples.map((day) => (
                  <tr key={day.date}>
                    <td>
                      <time dateTime={day.date}>{dayLabel(day.date)}</time>
                    </td>
                    <td className="numeric">{day.rounds.toLocaleString('en-GB')}</td>
                    <td className="numeric">{usd(day.wagered)}</td>
                    <td className="numeric">{usd(day.paid)}</td>
                    <td className="numeric">{rtpLabel(day.rtp)}</td>
                  </tr>
                ))}
              </Table>
            </details>
          </>
        ) : (
          <Empty>No settled rounds in this period.</Empty>
        ))}
    </section>
  );
}
