import { Equation, Metrics, Model, ProbabilityPlot, Schedule } from './components';
import profiles from './generated/profiles.json';
import { expectedReturn, multiple, probability, wheelOutcomes } from './math';

const { multipliersHundredths, stakesMinor } = profiles.wheel;
const sectorCount = multipliersHundredths.length;
const multiplierSum = multipliersHundredths.reduce((total, multiplier) => total + multiplier, 0);
const outcomes = wheelOutcomes();
const rtp = expectedReturn(outcomes);
const netWinSectors = outcomes.reduce(
  (total, { payout, count }) => total + (payout > 1 ? count : 0),
  0,
);
const topPayout = outcomes[outcomes.length - 1];

export function Wheel() {
  return (
    <>
      <Metrics
        items={[
          {
            label: 'Theoretical RTP',
            value: probability(rtp),
            context: `${probability(1 - rtp)} house edge`,
            color: 'payout',
          },
          {
            label: 'Net win probability',
            value: probability(netWinSectors / sectorCount),
            context: `${netWinSectors} of ${sectorCount} sectors pay more than 1×`,
            color: 'probability',
          },
          {
            label: 'Top payout',
            value: multiple(topPayout.payout),
            context: `${probability(topPayout.probability)} chance`,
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
            detail: `${outcome.count} of ${sectorCount}`,
          }))}
        />
        <Model>
          <div className="model-block">
            <h4>Probability from sector counts</h4>
            <Equation
              label={`Probability of multiplier x equals its sector count divided by ${sectorCount}`}
            >
              <mrow className="probability">
                <mi>P</mi>
                <mo>(</mo>
                <mi>X</mi>
                <mo>=</mo>
                <mi>x</mi>
                <mo>)</mo>
              </mrow>
              <mo>=</mo>
              <mfrac>
                <msub>
                  <mi>n</mi>
                  <mi>x</mi>
                </msub>
                <mn>{sectorCount}</mn>
              </mfrac>
            </Equation>
            <p>
              <var>n</var>
              <sub>x</sub> sectors pay gross multiplier <var>x</var>. A 1× sector returns the stake.
            </p>
          </div>
          <div className="model-block">
            <h4>Expected return</h4>
            <Equation
              label={`RTP is the sum of the sector multipliers divided by 100 times the number of sectors, or ${multiplierSum} over ${100 * sectorCount}, which equals ${probability(rtp)}`}
            >
              <mi className="payout" mathvariant="normal">
                RTP
              </mi>
              <mo>=</mo>
              <mfrac>
                <mrow>
                  <munderover>
                    <mo>∑</mo>
                    <mrow>
                      <mi>i</mi>
                      <mo>=</mo>
                      <mn>1</mn>
                    </mrow>
                    <mi>n</mi>
                  </munderover>
                  <msub>
                    <mi>m</mi>
                    <mi>i</mi>
                  </msub>
                </mrow>
                <mrow>
                  <mn>100</mn>
                  <mi>n</mi>
                </mrow>
              </mfrac>
              <mo>=</mo>
              <mfrac>
                <mn>{multiplierSum}</mn>
                <mn>{100 * sectorCount}</mn>
              </mfrac>
              <mo>=</mo>
              <mn className="payout">{probability(rtp)}</mn>
            </Equation>
            <p>
              The engine stores each sector multiplier <var>m</var>
              <sub>i</sub> in hundredths. There are <var>n</var> = {sectorCount} sectors.
            </p>
          </div>
          <div className="model-block">
            <h4>Settlement</h4>
            <Equation label="Gross payout W equals stake B times the chosen sector multiplier in hundredths, divided by 100">
              <mi className="payout">W</mi>
              <mo>=</mo>
              <mfrac>
                <mrow>
                  <mi>B</mi>
                  <msub>
                    <mi>m</mi>
                    <mi>i</mi>
                  </msub>
                </mrow>
                <mn>100</mn>
              </mfrac>
            </Equation>
            <p>
              Each accepted stake ({stakesMinor.join(', ')} in minor units) gives an exact
              minor-unit payout on every sector.
            </p>
          </div>
        </Model>
      </div>
      <Schedule
        title="Star Wheel paytable"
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
