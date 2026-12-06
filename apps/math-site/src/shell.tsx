import { useState } from 'react';
import {
  Equation,
  Metrics,
  Model,
  ProbabilityPlot,
  Schedule,
  Select,
  Sequence,
} from './components';
import {
  expectedReturn,
  multiple,
  probability,
  shellCupCount,
  shellModes,
  shellOutcomes,
} from './math';

const modeOptions = shellModes.map(({ balls, label }) => ({ value: balls, label }));

export function Shell() {
  const [ballCount, setBallCount] = useState<number>(shellModes[0].balls);
  const mode = shellModes.find(({ balls }) => balls === ballCount) ?? shellModes[0];
  const outcomes = shellOutcomes(mode);
  const [, hit] = outcomes;
  const rtp = expectedReturn(outcomes);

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
            label: 'Hit probability',
            value: probability(hit.probability),
            context: `${mode.balls} of ${shellCupCount} cups`,
            color: 'probability',
          },
          {
            label: 'Hit pays',
            value: multiple(hit.payout),
            context: 'Gross return on a hit',
          },
        ]}
      />
      <div className="analysis-grid">
        <ProbabilityPlot
          title="Outcome distribution"
          description="Hit and miss probabilities for the selected mode."
          axis="Outcome"
          initial={1}
          points={outcomes.map(({ label, payout, probability: chance }) => ({
            label,
            probability: chance,
            detail: multiple(payout),
          }))}
          controls={
            <Select
              label="Ball count"
              value={mode.balls}
              options={modeOptions}
              onChange={setBallCount}
            />
          }
        />
        <Model>
          <div className="model-block">
            <h4>Chance of a hit</h4>
            <Equation
              label={`Hit probability equals ball count k over ${shellCupCount}, or ${mode.balls} over ${shellCupCount}`}
            >
              <msub className="probability">
                <mi>p</mi>
                <mi mathvariant="normal">hit</mi>
              </msub>
              <mo>=</mo>
              <mfrac>
                <mi>k</mi>
                <mn>{shellCupCount}</mn>
              </mfrac>
              <mo>=</mo>
              <mfrac className="probability">
                <mn>{mode.balls}</mn>
                <mn>{shellCupCount}</mn>
              </mfrac>
            </Equation>
            <p>
              There are <var>k</var> balls, each in a different cup. The draw gives each of the
              three positions the same chance of containing a ball.
            </p>
          </div>
          <div className="model-block">
            <h4>Expected return</h4>
            <Equation
              label={`RTP equals hit probability times the hit multiplier, or ${mode.balls} over ${shellCupCount} times ${hit.payout}, which equals ${probability(rtp)}`}
            >
              <mi className="payout" mathvariant="normal">
                RTP
              </mi>
              <mo>=</mo>
              <mfrac className="probability">
                <mn>{mode.balls}</mn>
                <mn>{shellCupCount}</mn>
              </mfrac>
              <mo>·</mo>
              <mn>{hit.payout}</mn>
              <mo>=</mo>
              <mn className="payout">{probability(rtp)}</mn>
            </Equation>
            <p>
              A miss pays zero. Both modes return an average of 96% of the stake, with a higher hit
              rate and a smaller payout in two-ball mode.
            </p>
          </div>
        </Model>
      </div>
      <Sequence
        title="Round resolution"
        steps={[
          {
            title: 'Draw the layout',
            description:
              'Draw one cup uniformly. It is the only cup with a ball in one-ball mode and the only empty cup in two-ball mode.',
          },
          {
            title: 'Choose a cup',
            description: 'The visible shuffle plays independently of the draw. Pick any one cup.',
          },
          {
            title: 'Settle the bet',
            description:
              'Multiply the stake by the mode’s payout when the chosen cup holds a ball.',
          },
        ]}
      />
      <Schedule
        title="Shell paytable"
        headers={['Mode', 'Hit chance', 'Miss chance', 'Hit pays', 'RTP']}
        rows={shellModes.map((entry) => {
          const outcomes = shellOutcomes(entry);
          const [miss, hit] = outcomes;
          return [
            entry.label,
            probability(hit.probability),
            probability(miss.probability),
            multiple(hit.payout),
            probability(expectedReturn(outcomes)),
          ];
        })}
      />
    </>
  );
}
