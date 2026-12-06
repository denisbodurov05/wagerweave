import { useState } from 'react';
import type { ReactNode } from 'react';
import {
  Binomial,
  Equation,
  Metrics,
  Model,
  ProbabilityPlot,
  Schedule,
  Select,
} from './components';
import { riskLevels } from './data';
import profile from './generated/profiles.json';
import {
  expectedReturn,
  minesOutcomes,
  multiple,
  plinkoOutcomes,
  probability,
  spireOutcomes,
} from './math';

const riskOptions = riskLevels.map((label, value) => ({ label, value }));
const rowOptions = profile.plinko.multipliersHundredths.map((_, index) => {
  const value = index + profile.plinko.minRows;
  return { label: String(value), value };
});
const mineOptions = profile.mines.payoutsMinor.map((_, index) => ({
  label: String(index + 1),
  value: index + 1,
}));

export function Plinko() {
  const [rows, setRows] = useState(profile.plinko.defaultRows);
  const [risk, setRisk] = useState(1);
  const outcomes = plinkoOutcomes(rows, risk);
  const breakEvenOrBetter = outcomes.reduce(
    (total, outcome) => total + (outcome.payout >= 1 ? outcome.probability : 0),
    0,
  );

  return (
    <>
      <Metrics
        items={[
          {
            label: 'Theoretical RTP',
            value: probability(expectedReturn(outcomes)),
            context: 'For the selected board',
            color: 'payout',
          },
          {
            label: 'At least 1×',
            value: probability(breakEvenOrBetter),
            context: 'Per ball',
            color: 'probability',
          },
          {
            label: 'Top payout',
            value: multiple(outcomes[0].payout),
            context: 'In either edge pocket',
          },
        ]}
      />
      <div className="analysis-grid">
        <ProbabilityPlot
          title="Pocket distribution"
          description="One ball across the selected board."
          axis="Pocket"
          initial={Math.floor(rows / 2)}
          points={outcomes.map((outcome, pocket) => ({
            label: String(pocket),
            probability: outcome.probability,
            detail: multiple(outcome.payout),
          }))}
          controls={
            <>
              <Select label="Rows" options={rowOptions} value={rows} onChange={setRows} />
              <Select label="Risk" options={riskOptions} value={risk} onChange={setRisk} />
            </>
          }
        />
        <Model>
          <div className="model-block">
            <h4>Pocket probability</h4>
            <Equation label="The probability of pocket k is n choose k divided by 2 to the power n">
              <mrow className="probability">
                <mi>P</mi>
                <mo>(</mo>
                <mi>k</mi>
                <mo>)</mo>
              </mrow>
              <mo>=</mo>
              <mfrac>
                <Binomial top={<mi>n</mi>} bottom={<mi>k</mi>} />
                <msup>
                  <mn>2</mn>
                  <mi>n</mi>
                </msup>
              </mfrac>
            </Equation>
            <p>
              <var>n</var> is the row count. Pocket <var>k</var> is reached by taking exactly{' '}
              <var>k</var> right steps.
            </p>
          </div>
          <div className="model-block">
            <h4>Expected return</h4>
            <Equation label="RTP equals the sum over pockets k of the pocket probability times its multiplier">
              <mi className="payout" mathvariant="normal">
                RTP
              </mi>
              <mo>=</mo>
              <munderover>
                <mo>∑</mo>
                <mrow>
                  <mi>k</mi>
                  <mo>=</mo>
                  <mn>0</mn>
                </mrow>
                <mi>n</mi>
              </munderover>
              <mrow className="probability">
                <mi>P</mi>
                <mo>(</mo>
                <mi>k</mi>
                <mo>)</mo>
              </mrow>
              <mo>·</mo>
              <msub className="payout">
                <mi>m</mi>
                <mi>k</mi>
              </msub>
            </Equation>
            <p>
              <var>m</var>
              <sub>k</sub> is the gross multiplier. Each ball settles independently. Fractional
              minor units round up or down with probabilities that preserve the expected payout.
            </p>
          </div>
        </Model>
      </div>
      <Schedule
        title="Pocket paytable"
        headers={['Pocket', 'Probability', 'Gross payout']}
        rows={outcomes.map((outcome, pocket) => [
          pocket,
          probability(outcome.probability),
          multiple(outcome.payout),
        ])}
        note="The paytable and the distribution are symmetric around the middle of the board."
      />
    </>
  );
}

function CashoutModel({ children }: { children: ReactNode }) {
  return (
    <Model>
      <div className="model-block">
        <h4>Survival probability</h4>
        {children}
      </div>
      <div className="model-block">
        <h4>Cashout amount</h4>
        <Equation label="The cashout equals stake times 0.96 divided by the survival probability, rounded down to a whole minor unit">
          <msub className="payout">
            <mi>C</mi>
            <mi>k</mi>
          </msub>
          <mo>=</mo>
          <mo>⌊</mo>
          <mfrac>
            <mrow>
              <mn>0.96</mn>
              <mo>·</mo>
              <mi>B</mi>
            </mrow>
            <msub className="probability">
              <mi>p</mi>
              <mi>k</mi>
            </msub>
          </mfrac>
          <mo>⌋</mo>
        </Equation>
        <p>
          <var>B</var> is the stake in minor units. A fixed cashout target returns 96% in
          expectation before rounding. Settled payouts round down to a whole minor unit.
        </p>
      </div>
    </Model>
  );
}

function CashoutSchedule({
  title,
  axis,
  outcomes,
}: {
  title: string;
  axis: string;
  outcomes: { probability: number; payout: number }[];
}) {
  return (
    <Schedule
      title={title}
      headers={[axis, 'Survival probability', 'Gross cashout', 'RTP at target']}
      rows={outcomes.map((outcome, index) => [
        index + 1,
        probability(outcome.probability),
        multiple(outcome.payout),
        probability(outcome.probability * outcome.payout),
      ])}
      note="Gross cashout and RTP at each fixed target use a 1.00 credit stake and include payout rounding."
    />
  );
}

export function Mines() {
  const [mines, setMines] = useState(3);
  const tiles = profile.mines.tiles;
  const outcomes = minesOutcomes(mines);

  return (
    <>
      <Metrics
        items={[
          {
            label: 'RTP before rounding',
            value: '96%',
            context: 'For a fixed cashout target',
            color: 'payout',
          },
          {
            label: 'First pick survival',
            value: probability(outcomes[0].probability),
            context: `${tiles - mines} safe tiles of ${tiles}`,
            color: 'probability',
          },
          {
            label: 'Safe tiles',
            value: String(tiles - mines),
            context: `${mines} ${mines === 1 ? 'mine' : 'mines'} on the board`,
          },
        ]}
      />
      <div className="analysis-grid">
        <ProbabilityPlot
          title="Survival by safe picks"
          description="Chance of revealing at least this many safe tiles in succession."
          axis="Safe picks"
          detailLabel="Gross cashout"
          initial={2}
          points={outcomes.map((outcome, index) => ({
            label: String(index + 1),
            probability: outcome.probability,
            detail: multiple(outcome.payout),
          }))}
          controls={
            <Select label="Mines" options={mineOptions} value={mines} onChange={setMines} />
          }
        />
        <CashoutModel>
          <Equation label="The probability of k safe picks is 25 minus M choose k, divided by 25 choose k">
            <msub className="probability">
              <mi>p</mi>
              <mi>k</mi>
            </msub>
            <mo>=</mo>
            <mfrac>
              <Binomial
                top={
                  <mrow>
                    <mn>25</mn>
                    <mo>−</mo>
                    <mi>M</mi>
                  </mrow>
                }
                bottom={<mi>k</mi>}
              />
              <Binomial top={<mn>25</mn>} bottom={<mi>k</mi>} />
            </mfrac>
          </Equation>
          <p>
            With <var>M</var> mines and <var>k</var> safe picks already revealed, the next pick is
            safe with probability ({tiles} − <var>M</var> − <var>k</var>) / ({tiles} − <var>k</var>
            ). A mine pays zero. Revealing all safe tiles cashes out automatically.
          </p>
        </CashoutModel>
      </div>
      <CashoutSchedule title="Cashout ladder" axis="Safe picks" outcomes={outcomes} />
    </>
  );
}

export function Spire() {
  const [risk, setRisk] = useState(1);
  const { columns, safe } = profile.spire.layouts[risk];
  const outcomes = spireOutcomes(risk);
  const top = outcomes[outcomes.length - 1];

  return (
    <>
      <Metrics
        items={[
          {
            label: 'RTP before rounding',
            value: '96%',
            context: 'For a fixed cashout floor',
            color: 'payout',
          },
          {
            label: 'Survival each floor',
            value: probability(safe / columns),
            context: `${safe} safe tiles of ${columns}`,
            color: 'probability',
          },
          {
            label: 'Top-floor payout',
            value: multiple(top.payout),
            context: 'At a 1.00 credit stake',
          },
        ]}
      />
      <div className="analysis-grid">
        <ProbabilityPlot
          title="Survival by floor"
          description="Chance of clearing every floor up to the selected level."
          axis="Floor"
          detailLabel="Gross cashout"
          points={outcomes.map((outcome, index) => ({
            label: String(index + 1),
            probability: outcome.probability,
            detail: multiple(outcome.payout),
          }))}
          controls={<Select label="Risk" options={riskOptions} value={risk} onChange={setRisk} />}
        />
        <CashoutModel>
          <Equation label="The probability of clearing k floors is S divided by C raised to k">
            <msub className="probability">
              <mi>p</mi>
              <mi>k</mi>
            </msub>
            <mo>=</mo>
            <msup>
              <mrow>
                <mo>(</mo>
                <mfrac>
                  <mi>S</mi>
                  <mi>C</mi>
                </mfrac>
                <mo>)</mo>
              </mrow>
              <mi>k</mi>
            </msup>
          </Equation>
          <p>
            <var>S</var> of the <var>C</var> tiles are safe on each floor. Floors are independent.
            Hitting a mine pays zero. Clearing floor {profile.spire.floors} cashes out
            automatically.
          </p>
        </CashoutModel>
      </div>
      <CashoutSchedule title="Cashout ladder" axis="Floor" outcomes={outcomes} />
    </>
  );
}
