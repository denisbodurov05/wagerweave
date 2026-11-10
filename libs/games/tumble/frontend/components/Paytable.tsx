import type { SymbolsConfig } from '@wagerweave/frontend-runtime/skin';
import profile from '../generated/rules.json';
import { useGame } from '../store/game';
import type { Artwork } from './ControlButton';

const matchCounts = ['12+', '10–11', '8–9'];
const scatterPayouts = [
  { count: '6+', multiplier: 100 },
  { count: '5', multiplier: 5 },
  { count: '4', multiplier: 3 },
];

export function Paytable({ symbols, artwork }: { symbols: SymbolsConfig; artwork: Artwork }) {
  const bet = useGame((state) => state.betAmount);
  const payout = (multiplier: number) => `$${(bet * multiplier).toFixed(2)}`;
  const symbolArt = (id: number) => {
    const symbol = symbols.map[id];
    const src = symbol?.image
      ? artwork({ asset: symbol.image })
      : artwork({ atlas: symbols.atlasUrl, frame: symbol?.frame });
    return src && <img className="ww-paytable-art" src={src} alt="" draggable={false} />;
  };

  return (
    <>
      <div className="ww-rules-intro">
        <div>
          <h3>Paytable</h3>
          <p>Match 8 or more of the same symbol anywhere on the board.</p>
        </div>
        <span className="ww-menu-pill">
          Base bet <strong>{payout(1)}</strong>
        </span>
      </div>
      <ul className="ww-paytable-grid" aria-label="Standard symbol payouts">
        {profile.paytable
          .map((payouts, index) => ({ id: index + 1, payouts }))
          .reverse()
          .map(({ id, payouts }) => (
            <li className="ww-menu-card ww-paytable-symbol" key={id}>
              {symbolArt(id)}
              <h4>{symbols.map[id]?.name ?? `Symbol ${id}`}</h4>
              <dl aria-label="Payout by match count">
                {payouts.map((multiplier, tier) => (
                  <div key={matchCounts[tier]}>
                    <dt>{matchCounts[tier]}</dt>
                    <dd>{payout(multiplier)}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        <li className="ww-menu-card ww-paytable-symbol ww-paytable-scatter">
          {symbolArt(profile.scatterId)}
          <h4>Scatter</h4>
          <dl aria-label="Payout by scatter count">
            {scatterPayouts.map(({ count, multiplier }) => (
              <div key={count}>
                <dt>{count}</dt>
                <dd>{payout(multiplier)}</dd>
              </div>
            ))}
          </dl>
        </li>
      </ul>
      <p className="ww-paytable-note">
        {profile.freeSpins.scatters_for_entry}+ scatters on the final board of a paid spin also
        award {profile.freeSpins.start_count} free spins.
      </p>
    </>
  );
}
