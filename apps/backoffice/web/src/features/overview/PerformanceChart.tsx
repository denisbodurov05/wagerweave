import { useId, useState } from 'react';
import { usd } from '../../lib/format';
import { dayLabel, rtpLabel, type Sample } from './performance';

const width = 560;
const height = 152;
const compactUsd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 2,
});

function rtpTicks(samples: Sample[]) {
  const values = samples.flatMap(({ rtp }) => (rtp === null ? [] : [rtp]));
  const low = Math.min(100, ...values);
  const high = Math.max(100, ...values);
  const interval = Math.max(5, Math.ceil((high - low + 4) / 20) * 5);
  const bottom = Math.max(0, Math.floor((low - 2) / interval) * interval);
  const top = Math.ceil((high + 2) / interval) * interval;
  return Array.from(
    { length: (top - bottom) / interval + 1 },
    (_, index) => top - index * interval,
  );
}

export function PerformanceChart({
  metric,
  samples,
}: {
  metric: 'rtp' | 'volume';
  samples: Sample[];
}) {
  const [active, setActive] = useState<number>();
  const id = useId();
  const isRtp = metric === 'rtp';
  const volumePeak = Math.max(
    100,
    ...samples.flatMap((point) => [Number(point.wagered), Number(point.paid)]),
  );
  const ticks = isRtp
    ? rtpTicks(samples)
    : [1, 0.75, 0.5, 0.25, 0].map((fraction) => fraction * volumePeak);
  const max = ticks[0];
  const min = ticks[ticks.length - 1];
  const step = width / samples.length;
  const x = (index: number) => index * step + step / 2;
  const y = (value: number) => height - 6 - ((value - min) / (max - min)) * (height - 12);
  const recent = samples.findLastIndex((point) => point.rounds > 0);
  const selected = samples[active ?? recent];
  const dates = [samples[0], samples[Math.floor(samples.length / 2)], samples.at(-1)];
  const path = samples
    .map((point, index) => {
      if (point.rtp === null) return '';
      const command = samples[index - 1]?.rtp == null ? 'M' : 'L';
      return `${command} ${x(index)} ${y(point.rtp)}`;
    })
    .join(' ');

  return (
    <article className="performance-chart" aria-labelledby={id}>
      <header>
        <h3 id={id}>{isRtp ? 'Daily RTP' : 'Daily stake and payout'}</h3>
        {isRtp ? (
          <p>Payout divided by stake</p>
        ) : (
          <div className="chart-legend">
            <span className="chart-key stake">Stake</span>
            <span className="chart-key payout">Payout</span>
          </div>
        )}
      </header>
      <div className="chart-plot">
        <div className="chart-scale" aria-hidden="true">
          {ticks.map((tick) => (
            <span key={tick}>{isRtp ? `${tick}%` : compactUsd.format(tick / 100)}</span>
          ))}
        </div>
        <svg
          className="chart-canvas"
          role="img"
          aria-labelledby={id}
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          onPointerMove={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            const fraction = (event.clientX - rect.left) / rect.width;
            setActive(
              Math.min(samples.length - 1, Math.max(0, Math.floor(fraction * samples.length))),
            );
          }}
          onPointerLeave={() => setActive(undefined)}
        >
          {ticks.map((tick) => (
            <line
              key={tick}
              className="chart-gridline"
              data-reference={(isRtp && tick === 100) || undefined}
              x1={0}
              x2={width}
              y1={y(tick)}
              y2={y(tick)}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {active !== undefined && (
            <rect className="chart-highlight" x={active * step} width={step} height={height} />
          )}
          {isRtp ? (
            <>
              <path className="rtp-line" d={path} vectorEffect="non-scaling-stroke" />
              {samples.map(
                (point, index) =>
                  point.rtp !== null && (
                    <circle
                      key={point.date}
                      className="rtp-dot"
                      cx={x(index)}
                      cy={y(point.rtp)}
                      r={point === selected ? 4 : 1.8}
                      data-selected={point === selected || undefined}
                    />
                  ),
              )}
            </>
          ) : (
            samples.map((point, index) => {
              const bar = Math.min(12, step * 0.36);
              return (
                <g key={point.date}>
                  <rect
                    className="chart-stake"
                    x={x(index) - bar - 1}
                    width={bar}
                    y={y(Number(point.wagered))}
                    height={y(0) - y(Number(point.wagered))}
                    rx="1"
                  />
                  <rect
                    className="chart-payout"
                    x={x(index) + 1}
                    width={bar}
                    y={y(Number(point.paid))}
                    height={y(0) - y(Number(point.paid))}
                    rx="1"
                  />
                </g>
              );
            })
          )}
        </svg>
        <div className="chart-dates" aria-hidden="true">
          {dates.map((day, index) => (
            <span key={index}>{day && dayLabel(day.date)}</span>
          ))}
        </div>
      </div>
      {selected && (
        <div className="chart-readout">
          <time dateTime={selected.date}>{dayLabel(selected.date)}</time>
          {selected.rounds ? (
            <strong>
              {isRtp
                ? rtpLabel(selected.rtp)
                : `${usd(selected.wagered)} staked · ${usd(selected.paid)} paid`}
            </strong>
          ) : (
            <span>No settled rounds</span>
          )}
        </div>
      )}
    </article>
  );
}
