import { Equation, Metrics, Model, ProbabilityPlot, Schedule } from './components';
import { wheelSectors } from './data';
import { expectedReturn, multiple, probability } from './math';

const counts = new Map<number, number>();
for (const payout of wheelSectors) {
  counts.set(payout, (counts.get(payout) ?? 0) + 1);
}
const outcomes = [...counts]
  .sort(([first], [second]) => first - second)
  .map(([payout, count]) => ({
    payout,
    count,
    probability: count / wheelSectors.length,
  }));

export function Wheel() {
  return (
    <>
      <Metrics
        items={[
          {
            label: 'Theoretical RTP',
            value: probability(expectedReturn(outcomes)),
            context: 'Per spin',
            color: 'payout',
          },
          {
            label: 'Net win probability',
            value: probability(
              outcomes
                .filter(({ payout }) => payout > 1)
                .reduce((sum, outcome) => sum + outcome.probability, 0),
            ),
            context: 'Gross payout greater than 1×',
            color: 'probability',
          },
          {
            label: 'Top payout',
            value: multiple(Math.max(...wheelSectors)),
            context: 'One of 25 sectors',
          },
        ]}
      />
      <div className="analysis-grid">
        <ProbabilityPlot
          title="Sector payout distribution"
          description="Equal sectors grouped by gross multiplier."
          axis="Multiplier"
          detailLabel="Sectors"
          points={outcomes.map((outcome) => ({
            label: multiple(outcome.payout),
            probability: outcome.probability,
            detail: `${outcome.count} of ${wheelSectors.length}`,
          }))}
        />
        <Model>
          <div className="model-block">
            <h4>Probability from sector counts</h4>
            <Equation label="Probability of multiplier x equals its sector count divided by 25">
              <mrow className="probability">
                <mi>P</mi>
                <mo>(</mo>
                <mi>x</mi>
                <mo>)</mo>
              </mrow>
              <mo>=</mo>
              <mfrac>
                <msub>
                  <mi>n</mi>
                  <mi>x</mi>
                </msub>
                <mn>25</mn>
              </mfrac>
            </Equation>
            <p>
              <var>n</var>
              <sub>x</sub> sectors pay multiplier <var>x</var>. A 1× sector returns the stake.
            </p>
          </div>
          <div className="model-block">
            <h4>Expected return</h4>
            <Equation label="RTP is 5 times 1 plus 3 times 3 plus 1 times 10, divided by 25, which equals 0.96">
              <mi className="payout" mathvariant="normal">
                RTP
              </mi>
              <mo>=</mo>
              <mfrac>
                <mrow>
                  <mn>5</mn>
                  <mo>·</mo>
                  <mn>1</mn>
                  <mo>+</mo>
                  <mn>3</mn>
                  <mo>·</mo>
                  <mn>3</mn>
                  <mo>+</mo>
                  <mn>1</mn>
                  <mo>·</mo>
                  <mn>10</mn>
                </mrow>
                <mn>25</mn>
              </mfrac>
              <mo>=</mo>
              <mn className="payout">0.96</mn>
            </Equation>
            <p>
              The gross payout is the stake multiplied by the sector value. The multipliers are
              integers, so the payout is exact in minor units.
            </p>
          </div>
        </Model>
      </div>
      <Schedule
        title="Wheel paytable"
        headers={['Gross payout', 'Sectors', 'Probability', 'RTP contribution']}
        rows={outcomes.map(({ payout, count, probability: chance }) => [
          multiple(payout),
          count,
          probability(chance),
          probability(chance * payout),
        ])}
      />
    </>
  );
}
