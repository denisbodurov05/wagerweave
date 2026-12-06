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
import { cardRanks } from './data';
import profile from './generated/profiles.json';
import { hiloPayout, multiple, probability } from './math';

const shoeDecks = 6;
const natural = (2 * (shoeDecks * 4) * (shoeDecks * 16)) / (52 * shoeDecks * (52 * shoeDecks - 1));
const rankOptions = cardRanks.map((label, index) => ({ label, value: index + 1 }));

export function Blackjack() {
  return (
    <>
      <Metrics
        items={[
          {
            label: 'Theoretical RTP',
            value: 'Strategy-dependent',
            context: 'Hit and stand decisions affect return',
            color: 'payout',
          },
          {
            label: 'Opening natural',
            value: probability(natural),
            context: 'For any one player seat',
            color: 'probability',
          },
          {
            label: 'Natural payout',
            value: '3:2',
            context: '2.5× gross if the dealer has no natural',
          },
        ]}
      />
      <div className="analysis-grid">
        <ProbabilityPlot
          title="Opening hand distribution"
          description="Two cards dealt from a fresh 312-card shoe."
          axis="Opening hand"
          points={[
            { label: 'Natural', probability: natural, detail: '1× or 2.5×' },
            { label: 'Other hand', probability: 1 - natural, detail: '0× to 2×' },
          ]}
        />
        <Model>
          <div className="model-block">
            <h4>Chance of a natural</h4>
            <Equation label="Probability of a natural is 2 times 24 over 312 times 96 over 311">
              <mrow className="probability">
                <mi>P</mi>
                <mo>(</mo>
                <mi mathvariant="normal">natural</mi>
                <mo>)</mo>
              </mrow>
              <mo>=</mo>
              <mn>2</mn>
              <mo>·</mo>
              <mfrac>
                <mn>24</mn>
                <mn>312</mn>
              </mfrac>
              <mo>·</mo>
              <mfrac>
                <mn>96</mn>
                <mn>311</mn>
              </mfrac>
            </Equation>
            <p>
              A natural pairs an ace with a ten-value card in either order. The second card is drawn
              without replacement.
            </p>
          </div>
          <div className="model-block">
            <h4>Return per hand</h4>
            <Equation label="RTP equals 2.5 times the paid natural probability plus 2 times the ordinary win probability plus the push probability">
              <mi className="payout" mathvariant="normal">
                RTP
              </mi>
              <mo>=</mo>
              <mn>2.5</mn>
              <mo>·</mo>
              <msub className="probability">
                <mi>p</mi>
                <mi mathvariant="normal">BJ</mi>
              </msub>
              <mo>+</mo>
              <mn>2</mn>
              <mo>·</mo>
              <msub className="probability">
                <mi>p</mi>
                <mi mathvariant="normal">win</mi>
              </msub>
              <mo>+</mo>
              <msub className="probability">
                <mi>p</mi>
                <mi mathvariant="normal">push</mi>
              </msub>
            </Equation>
            <p>
              The terms count disjoint settlements under a specified strategy. With multiple seats,
              divide the sum of all expected payouts by the total stake.
            </p>
          </div>
        </Model>
      </div>
      <Sequence
        title="Settlement order"
        steps={[
          {
            title: 'Deal',
            description:
              'Deal two cards to each seat and the dealer. A dealer natural settles the round immediately.',
          },
          {
            title: 'Play each seat',
            description:
              'Hit or stand. More than 21 busts. An ace counts as 11 when the hand can stay at 21 or below.',
          },
          {
            title: 'Play the dealer',
            description:
              'If a live ordinary hand remains, the dealer hits below 17 and stands on hard or soft 17.',
          },
          {
            title: 'Compare and settle',
            description:
              'Settle the seats individually against the same dealer hand, then sum their gross payouts.',
          },
        ]}
      />
      <Schedule
        title="Blackjack payouts"
        headers={['Hand outcome', 'Gross payout', 'Net profit']}
        rows={[
          ['Natural against a dealer without a natural', '2.5×', '+1.5×'],
          ['Ordinary win, including a dealer bust', '2×', '+1×'],
          ['Push, including two naturals', '1×', '0×'],
          ['Loss or player bust', '0×', '−1×'],
        ]}
      />
    </>
  );
}

export function HiLo() {
  const [rank, setRank] = useState(7);
  const outcomes = [
    { label: 'Higher', ranks: 13 - rank },
    { label: 'Tie', ranks: 1 },
    { label: 'Lower', ranks: rank - 1 },
  ].map(({ label, ranks }) => ({
    label,
    probability: ranks / 13,
    detail:
      label === 'Tie'
        ? '0×'
        : ranks
          ? multiple(hiloPayout(ranks) / profile.exampleStakeMinor)
          : 'Unavailable',
  }));

  return (
    <>
      <Metrics
        items={[
          {
            label: 'Return per guess',
            value: '99%',
            context: 'Before minor-unit rounding',
            color: 'payout',
          },
          {
            label: 'Tie probability',
            value: probability(1 / 13),
            context: 'Ties pay zero',
            color: 'probability',
          },
          {
            label: 'Maximum streak',
            value: '5 picks',
            context: 'Automatic cashout on the fifth correct guess',
          },
        ]}
      />
      <div className="analysis-grid">
        <ProbabilityPlot
          title="Next-card distribution"
          description="Rank probabilities from the current card."
          axis="Next card"
          detailLabel="Payout at 1.00 credit"
          points={outcomes}
          controls={
            <Select label="Current rank" value={rank} options={rankOptions} onChange={setRank} />
          }
        />
        <Model>
          <div className="model-block">
            <h4>Higher and lower</h4>
            <Equation label="Higher probability is 13 minus r over 13. Lower probability is r minus 1 over 13.">
              <msub className="probability">
                <mi>p</mi>
                <mo>↑</mo>
              </msub>
              <mo>=</mo>
              <mfrac>
                <mrow>
                  <mn>13</mn>
                  <mo>−</mo>
                  <mi>r</mi>
                </mrow>
                <mn>13</mn>
              </mfrac>
              <mo>,</mo>
              <msub className="probability">
                <mi>p</mi>
                <mo>↓</mo>
              </msub>
              <mo>=</mo>
              <mfrac>
                <mrow>
                  <mi>r</mi>
                  <mo>−</mo>
                  <mn>1</mn>
                </mrow>
                <mn>13</mn>
              </mfrac>
            </Equation>
            <p>
              Each of the 13 ranks has four cards. Ace is rank 1 and king is rank 13. A direction
              with zero probability is unavailable.
            </p>
          </div>
          <div className="model-block">
            <h4>Price of a correct guess</h4>
            <Equation label="The next cashout value is 0.99 times the current value divided by the probability of a correct guess, rounded down">
              <mrow className="payout">
                <mi>V</mi>
                <mo>′</mo>
              </mrow>
              <mo>=</mo>
              <mo>⌊</mo>
              <mfrac>
                <mrow>
                  <mn>0.99</mn>
                  <mo>·</mo>
                  <mi>V</mi>
                </mrow>
                <mi className="probability">p</mi>
              </mfrac>
              <mo>⌋</mo>
            </Equation>
            <p>
              <var>V</var> is the stake on the first guess and the current cashout thereafter, in
              minor units. An incorrect guess pays zero.
            </p>
          </div>
        </Model>
      </div>
      <Schedule
        title="Return at a fixed streak"
        headers={['Correct guesses before cashout', 'Theoretical RTP before rounding']}
        rows={Array.from({ length: 5 }, (_, index) => [
          index + 1,
          probability(0.99 ** (index + 1)),
        ])}
        note="For a target of k correct guesses, the per-guess return compounds as 0.99 raised to k. The settled return also reflects rounding after each correct guess."
      />
    </>
  );
}
