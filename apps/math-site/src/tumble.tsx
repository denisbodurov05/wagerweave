import { Equation, Metrics, Model, Schedule, Sequence } from './components';
import profile from './generated/profiles.json';
import { multiple } from './math';

const rules = profile.tumble;

export function Tumble() {
  return (
    <>
      <Metrics
        items={[
          {
            label: 'Profile RTP target',
            value: rules.rtpTarget + '%',
            context: 'Configured design target',
            color: 'payout',
          },
          {
            label: 'Symbol grid',
            value: `${rules.columns} × ${rules.rows}`,
            context: `Pays from ${rules.minimumCount} matching symbols`,
          },
          {
            label: 'Free spins on entry',
            value: String(rules.entrySpins),
            context: `From ${rules.entryScatters}+ scatters on the final board`,
          },
        ]}
      />
      <div className="analysis-grid">
        <Sequence
          title="How a spin settles"
          steps={[
            {
              title: 'Draw the grid',
              description: 'Use the symbol distribution for the current wager mode or free spin.',
            },
            {
              title: 'Score each tumble',
              description:
                'Count matching standard symbols anywhere on the board and add all qualifying payouts.',
            },
            {
              title: 'Clear and refill',
              description:
                'Clear the winning symbols, let the others fall, and refill the gaps. Repeat while matches pay.',
            },
            {
              title: 'Settle the final board',
              description:
                'Add the scatter award. During free spins, apply the sum of the multiplier symbols when any appear.',
            },
          ]}
        />
        <Model>
          <div className="model-block">
            <h4>Gross return per spin</h4>
            <Equation label="Spin payout equals base stake times the sum of tumble payouts and scatter payout, times the spin multiplier">
              <msub className="payout">
                <mi>W</mi>
                <mi mathvariant="normal">spin</mi>
              </msub>
              <mo>=</mo>
              <mi>b</mi>
              <mo>·</mo>
              <mo>(</mo>
              <mo>∑</mo>
              <msub>
                <mi>T</mi>
                <mi>t</mi>
              </msub>
              <mo>+</mo>
              <mi>S</mi>
              <mo>)</mo>
              <mo>·</mo>
              <mi className="payout">M</mi>
            </Equation>
            <p>
              <var>T</var>
              <sub>t</sub> sums the matching-symbol paytable awards at tumble <var>t</var>. Scatters
              add <var>S</var> from the final board. <var>M</var> equals 1 by default, or the sum of
              the final multipliers during a free spin.
            </p>
          </div>
          <div className="model-block">
            <h4>Return per paid round</h4>
            <Equation label="RTP for a mode is the expected paid-spin payout plus all free-spin payouts divided by the actual wager for that mode">
              <msub className="payout">
                <mi mathvariant="normal">RTP</mi>
                <mi>m</mi>
              </msub>
              <mo>=</mo>
              <mfrac>
                <mrow>
                  <mi>𝔼</mi>
                  <mo>[</mo>
                  <msub>
                    <mi>W</mi>
                    <mi mathvariant="normal">paid</mi>
                  </msub>
                  <mo>+</mo>
                  <mo>∑</mo>
                  <msub>
                    <mi>W</mi>
                    <mi mathvariant="normal">free</mi>
                  </msub>
                  <mo>]</mo>
                </mrow>
                <mrow>
                  <mi>b</mi>
                  <mo>·</mo>
                  <msub>
                    <mi>c</mi>
                    <mi>m</mi>
                  </msub>
                </mrow>
              </mfrac>
            </Equation>
            <p>
              <var>b</var> is the base stake and <var>c</var>
              <sub>m</sub> is the mode’s cost multiplier. Expected return includes all awarded and
              retriggered spins.
            </p>
          </div>
        </Model>
      </div>
      <div className="analysis-grid">
        <Schedule
          title="Matching-symbol paytable"
          headers={['Symbol', '8–9 matches', '10–11 matches', '12+ matches']}
          rows={rules.paytable.map(([top, middle, base], index) => [
            `Symbol ${index + 1}`,
            multiple(base),
            multiple(middle),
            multiple(top),
          ])}
          note="Multipliers apply to the base stake for each qualifying count on a tumble."
        />
        <div className="panel bonus-panel">
          <h3>Scatters and free spins</h3>
          <p>
            Four scatters pay 3×, five pay 5× and six or more pay 100× the base stake. Count
            scatters on the final board of the spin.
          </p>
          <p>
            A paid spin with at least {rules.entryScatters} scatters awards {rules.entrySpins} free
            spins. At least {rules.retriggerScatters} scatters on a free spin add{' '}
            {rules.retriggerSpins} more.
          </p>
          <h4>Free-spin multiplier values</h4>
          <ul className="multiplier-values" aria-label="Possible free-spin multiplier values">
            {rules.multiplierValues.map((value) => (
              <li key={value}>{multiple(value)}</li>
            ))}
          </ul>
        </div>
      </div>
      <Schedule
        title="Wager modes"
        headers={['Mode', 'Wager', 'Entry rule']}
        rows={[
          ['Standard', '1×', 'Free spins require the scatter threshold'],
          [
            'Double Chance',
            multiple(rules.doubleChanceCost),
            'Paid spins draw from the Double Chance distribution',
          ],
          [
            'Feature Buy',
            multiple(rules.featureCost),
            'Opening grid includes enough scatters for free spins',
          ],
        ]}
        note="Blossom Bounty, Tropical Treats, Harvest Haven and Frosted Feast share this mathematical model."
      />
    </>
  );
}
