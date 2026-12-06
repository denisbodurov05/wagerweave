import { useId, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { probability } from './math';

type Metric = { label: string; value: string; context: string; color?: 'payout' | 'probability' };

export function Metrics({ items }: { items: Metric[] }) {
  return (
    <dl className="metrics" aria-label="Game math summary">
      {items.map(({ label, value, context, color }) => (
        <div className="metric" key={label}>
          <dt>{label}</dt>
          <dd className={color}>{value}</dd>
          <dd className="metric-context">{context}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: number;
  options: { value: number; label: string }[];
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div className="select-field">
      <label htmlFor={id}>{label}</label>
      <span className="select-wrap">
        <select
          id={id}
          value={value}
          onChange={(event) => onChange(Number(event.currentTarget.value))}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown size={14} aria-hidden="true" />
      </span>
    </div>
  );
}

type PlotPoint = { label: string; probability: number; detail: string };
const plotScales = [0.05, 0.1, 0.2, 0.3, 0.4, 0.6, 0.8, 1];
const plotTicks = [1, 0.75, 0.5, 0.25, 0];

export function ProbabilityPlot({
  title,
  description,
  points,
  axis,
  detailLabel = 'Gross payout',
  controls,
  initial = 0,
}: {
  title: string;
  description: string;
  points: PlotPoint[];
  axis: string;
  detailLabel?: string;
  controls?: ReactNode;
  initial?: number;
}) {
  const [selected, setSelected] = useState(initial);
  const max = Math.max(...points.map((point) => point.probability));
  const scale = plotScales.find((stop) => stop >= max) ?? 1;
  const activeIndex = Math.min(selected, points.length - 1);
  const active = points[activeIndex];
  const dense = points.length > 10;

  return (
    <figure className="panel plot-panel">
      <figcaption className="panel-heading">
        <h3>{title}</h3>
        <p>{description}</p>
      </figcaption>
      {controls && <div className="chart-controls">{controls}</div>}
      <div className="chart-key">
        <span /> Probability
      </div>
      <div className="plot" style={{ '--columns': points.length } as CSSProperties}>
        <div className="plot-ticks" aria-hidden="true">
          {plotTicks.map((tick) => (
            <span key={tick}>{probability(tick * scale)}</span>
          ))}
        </div>
        <div className="plot-columns" role="group" aria-label={title}>
          {points.map((point, index) => (
            <button
              type="button"
              key={point.label}
              className="plot-column"
              aria-pressed={index === activeIndex}
              aria-label={`${axis} ${point.label}, probability ${probability(point.probability)}, ${detailLabel.toLowerCase()} ${point.detail}`}
              onClick={() => setSelected(index)}
            >
              <span
                className="plot-bar"
                style={{ height: `${(point.probability / scale) * 100}%` }}
              />
            </button>
          ))}
        </div>
        <div className="plot-x-ticks" data-dense={dense} aria-hidden="true">
          {points.map((point, index) => (
            <span key={point.label} data-current={index === activeIndex}>
              {point.label}
            </span>
          ))}
        </div>
        <p className="plot-axis" aria-hidden="true">
          {axis}
        </p>
      </div>
      <dl className="chart-readout" aria-live="polite">
        <div>
          <dt>{axis}</dt>
          <dd>{active.label}</dd>
        </div>
        <div>
          <dt>Probability</dt>
          <dd className="probability">{probability(active.probability)}</dd>
        </div>
        <div>
          <dt>{detailLabel}</dt>
          <dd className="payout">{active.detail}</dd>
        </div>
      </dl>
    </figure>
  );
}

export function Equation({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="equation">
      <math display="block" aria-label={label}>
        {children}
      </math>
    </div>
  );
}

export function Binomial({ top, bottom }: { top: ReactNode; bottom: ReactNode }) {
  return (
    <mrow>
      <mo>(</mo>
      <mfrac linethickness="0">
        {top}
        {bottom}
      </mfrac>
      <mo>)</mo>
    </mrow>
  );
}

export function Model({ children }: { children: ReactNode }) {
  return (
    <section className="panel model-panel">
      <h3>Mathematical model</h3>
      {children}
    </section>
  );
}

export function Sequence({
  title,
  steps,
}: {
  title: string;
  steps: { title: string; description: string }[];
}) {
  return (
    <section className="panel sequence-panel">
      <h3>{title}</h3>
      <ol className="sequence" style={{ '--steps': steps.length } as CSSProperties}>
        {steps.map((step, index) => (
          <li key={step.title}>
            <span className="sequence-title">{step.title}</span>
            <p>{step.description}</p>
            {index < steps.length - 1 && <ArrowRight size={17} aria-hidden="true" />}
          </li>
        ))}
      </ol>
    </section>
  );
}

export function Schedule({
  title,
  headers,
  rows,
  note,
}: {
  title: string;
  headers: string[];
  rows: (string | number)[][];
  note?: string;
}) {
  return (
    <section className="panel schedule-panel">
      <h3>{title}</h3>
      {note && <p>{note}</p>}
      <div className="table-scroll">
        <table aria-label={title}>
          <thead>
            <tr>
              {headers.map((header) => (
                <th scope="col" key={header}>
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, ...cells]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                {cells.map((cell, index) => (
                  <td key={headers[index + 1]}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
