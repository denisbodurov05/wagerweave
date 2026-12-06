import { ArrowDown, ArrowUpRight, ChevronDown, ChevronRight } from 'lucide-react';
import { Mines, Plinko, Spire } from './board-games';
import { Blackjack, HiLo } from './card-games';
import { Equation } from './components';
import { games } from './data';
import type { GameId } from './data';
import { Tumble } from './tumble';
import { Wheel } from './wheel';

const views = {
  plinko: Plinko,
  mines: Mines,
  spire: Spire,
  tumble: Tumble,
  blackjack: Blackjack,
  hilo: HiLo,
  wheel: Wheel,
};
const gameEntries = Object.entries(games);

function gameHref(id: string) {
  return `/?game=${id}`;
}

export function App({ gameId }: { gameId: GameId }) {
  const game = games[gameId];
  const Game = views[gameId];
  const Icon = game.icon;

  return (
    <>
      <a className="skip-link" href="#game-title">
        Skip to game mathematics
      </a>
      <header className="site-header">
        <div className="shell header-inner">
          <a className="brand" href="/" aria-label="Wagerweave Game Mathematics home">
            <span className="brand-mark" aria-hidden="true" />
            <span>Wagerweave</span>
          </a>
          <a className="header-link" href="https://wagerweave.com/">
            Studio site <ArrowUpRight size={16} aria-hidden="true" />
          </a>
        </div>
      </header>
      <main className="shell">
        <div className="intro">
          <div>
            <h1>Game mathematics</h1>
            <p>Probability models, payout tables and theoretical returns for Wagerweave games.</p>
          </div>
          <a className="intro-link" href="#return-and-notation">
            Return and notation <ArrowDown size={16} aria-hidden="true" />
          </a>
        </div>
        <div className="workspace">
          <aside className="sidebar">
            <nav className="game-nav panel" aria-label="Games">
              <h2>Games</h2>
              {gameEntries.map(([id, entry]) => {
                const GameIcon = entry.icon;
                return (
                  <a key={id} href={gameHref(id)} aria-current={id === gameId ? 'page' : undefined}>
                    <GameIcon size={18} aria-hidden="true" />
                    <span>{entry.name}</span>
                    {id === gameId && (
                      <ChevronRight className="nav-chevron" size={16} aria-hidden="true" />
                    )}
                  </a>
                );
              })}
            </nav>
            <div className="mobile-games">
              <label htmlFor="game-picker">Game</label>
              <span className="select-wrap">
                <select
                  id="game-picker"
                  value={gameId}
                  onChange={(event) => window.location.assign(gameHref(event.currentTarget.value))}
                >
                  {gameEntries.map(([id, entry]) => (
                    <option key={id} value={id}>
                      {entry.name}
                    </option>
                  ))}
                </select>
                <ChevronDown size={16} aria-hidden="true" />
              </span>
            </div>
          </aside>
          <article className="game" aria-labelledby="game-title">
            <header className="game-header">
              <div className="game-title">
                <div className="game-icon">
                  <Icon size={25} aria-hidden="true" />
                </div>
                <h2 id="game-title" tabIndex={-1}>
                  {game.name}
                </h2>
                <span className="version">{game.version}</span>
                {'preview' in game && <span className="preview">Preview</span>}
              </div>
              <p>{game.description}</p>
            </header>
            <Game />
            <section className="panel notation" id="return-and-notation">
              <h3>Return and notation</h3>
              <div className="notation-grid">
                <Equation label="Return to player is the expected gross payout divided by the stake">
                  <mi className="payout" mathvariant="normal">
                    RTP
                  </mi>
                  <mo>=</mo>
                  <mfrac>
                    <mrow>
                      <mi>𝔼</mi>
                      <mo>[</mo>
                      <mi>W</mi>
                      <mo>]</mo>
                    </mrow>
                    <mi>B</mi>
                  </mfrac>
                </Equation>
                <dl>
                  <div>
                    <dt>Return to player (RTP)</dt>
                    <dd>
                      Long-run average payout as a share of the total wagered. In the equation,{' '}
                      <var>W</var> is gross payout and <var>B</var> is a fixed stake.
                    </dd>
                  </div>
                  <div>
                    <dt>Gross payout</dt>
                    <dd>
                      Total amount returned on settlement. A 1× payout returns the stake. Net profit
                      equals the gross payout minus the amount wagered.
                    </dd>
                  </div>
                  <div>
                    <dt>Minor unit</dt>
                    <dd>
                      The smallest unit used to settle payouts. The examples on this site use 100
                      minor units per credit.
                    </dd>
                  </div>
                </dl>
              </div>
            </section>
          </article>
        </div>
      </main>
      <footer className="shell site-footer">
        <span>Wagerweave</span>
        <a href="https://wagerweave.com/games">
          Game catalogue <ArrowUpRight size={15} aria-hidden="true" />
        </a>
      </footer>
    </>
  );
}
