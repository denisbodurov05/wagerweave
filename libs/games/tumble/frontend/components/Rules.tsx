import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { SkinManifest } from '@wagerweave/frontend-runtime/skin';
import profile from '../generated/rules.json';
import { BET_STEPS, wagerCost } from '../store/game';
import type { Artwork } from './ControlButton';
import { Paytable } from './Paytable';

const sections = ['Paytable', 'Tumbles & bets', 'Free spins', 'Controls', 'Autoplay'] as const;

export function Rules({ skin, artwork }: { skin: SkinManifest; artwork: Artwork }) {
  const [page, setPage] = useState(0);
  const section = sections[page];
  const freeSpins = profile.freeSpins;
  const multiplierImage = skin.symbols.multiplierImage;
  const multiplierArt =
    section === 'Free spins' && multiplierImage ? artwork({ asset: multiplierImage }) : undefined;

  return (
    <div className="ww-rules">
      <nav className="ww-rules-nav" aria-label="Rules sections">
        {sections.map((label, index) => (
          <button
            type="button"
            key={label}
            aria-current={page === index ? 'page' : undefined}
            onClick={() => setPage(index)}
          >
            {label}
          </button>
        ))}
      </nav>
      <div className="ww-rules-page" key={section}>
        {section === 'Paytable' && <Paytable symbols={skin.symbols} artwork={artwork} />}
        {section === 'Tumbles & bets' && (
          <>
            <h3>How tumbles work</h3>
            <ol className="ww-menu-card ww-rules-steps">
              <li>
                Every group of matching symbols that qualifies for a payout contributes to the win.
              </li>
              <li>
                Winning symbols clear. The remaining symbols fall, and new symbols fill the gaps.
              </li>
              <li>
                The sequence repeats until there are no more winning matches. Scatters pay on the
                final board.
              </li>
            </ol>
            <div className="ww-rules-cards">
              <section className="ww-menu-card">
                <span className="ww-menu-pill">{wagerCost(1, 'DoubleChance')}× base bet</span>
                <h4>Double Chance</h4>
                <p>Scatters appear more often in paid spins. Payouts still use the base bet.</p>
              </section>
              <section className="ww-menu-card">
                <span className="ww-menu-pill">{wagerCost(1, 'FeatureSpin')}× base bet</span>
                <h4>Buy Feature</h4>
                <p>
                  Guarantees enough scatters to enter the free spins feature on the opening board.
                </p>
              </section>
            </div>
          </>
        )}
        {section === 'Free spins' && (
          <>
            <h3>Free spins &amp; multipliers</h3>
            <div className="ww-rules-cards">
              <section className="ww-menu-card">
                <span className="ww-menu-pill">{freeSpins.scatters_for_entry}+ scatters</span>
                <h4>Start with {freeSpins.start_count} free spins</h4>
                <p>Land the required scatters anywhere on the final board of a paid spin.</p>
              </section>
              <section className="ww-menu-card">
                <span className="ww-menu-pill">{freeSpins.scatters_for_retrigger}+ scatters</span>
                <h4>Earn {freeSpins.retrigger_adds} extra spins</h4>
                <p>Land the required scatters on the final board of any free spin.</p>
              </section>
            </div>
            <section className="ww-menu-card">
              <h4>Multiplier values</h4>
              <p>
                Multipliers appear during free spins and stay on the board through the tumbles. At
                the end of each spin, their values add together and multiply that spin’s total
                tumble and scatter wins.
              </p>
              <ul className="ww-multiplier-list" aria-label="Possible multiplier values">
                {profile.multiplierValues.map((value) => (
                  <li key={value} className={multiplierArt ? 'ww-multiplier-symbol' : undefined}>
                    {multiplierArt && <img src={multiplierArt} alt="" draggable={false} />}
                    <span>X{value}</span>
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
        {section === 'Controls' && (
          <>
            <h3>How to play</h3>
            <dl className="ww-menu-card ww-rules-controls">
              <div>
                <dt>− / +</dt>
                <dd>Change the base bet by one step.</dd>
              </div>
              <div>
                <dt>Spin / Space</dt>
                <dd>Start a spin with the current wager.</dd>
              </div>
              <div>
                <dt>Settings</dt>
                <dd>Adjust the base bet and the two audio levels.</dd>
              </div>
              <div>
                <dt>Sound</dt>
                <dd>Mute or restore sound effects and music together.</dd>
              </div>
              <div>
                <dt>Balance &amp; bet</dt>
                <dd>See your remaining demo credits and the cost of your next spin.</dd>
              </div>
            </dl>
            <p className="ww-paytable-note">
              Base bet range ${BET_STEPS[0].toFixed(2)}–$
              {BET_STEPS[BET_STEPS.length - 1].toFixed(2)}
              {' · '}Target RTP {profile.rtpTarget}%{' · '}Demo play
            </p>
          </>
        )}
        {section === 'Autoplay' && (
          <>
            <h3>Autoplay</h3>
            <ol className="ww-menu-card ww-rules-steps">
              <li>Open Autoplay, choose the number of rounds, then press Start.</li>
              <li>
                The button shows the remaining rounds. Press Stop to prevent the next automatic
                spin.
              </li>
              <li>
                Autoplay pauses while a menu or feature prompt is open and stops if a spin cannot be
                completed.
              </li>
            </ol>
          </>
        )}
      </div>
      <footer className="ww-rules-footer">
        <span aria-live="polite">
          {page + 1} / {sections.length}
        </span>
        <div>
          <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>
            <ChevronLeft aria-hidden="true" /> Previous
          </button>
          <button
            type="button"
            disabled={page === sections.length - 1}
            onClick={() => setPage(page + 1)}
          >
            Next <ChevronRight aria-hidden="true" />
          </button>
        </div>
      </footer>
    </div>
  );
}
