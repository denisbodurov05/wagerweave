import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { CardGame } from '@wagerweave/cards-frontend';
import { prepareSandboxGame, TumbleGame } from '@wagerweave/tumble-frontend';
import { PlinkoGame } from '@wagerweave/plinko-frontend';
import { MinesGame } from '@wagerweave/mines-frontend';
import { SpireGame } from '@wagerweave/spire-frontend';
import { openSandbox } from '@wagerweave/client-common/sandbox';
import './style.css';

const query = new URLSearchParams(window.location.search);
if (query.get('demo') === '1' && window.parent !== window) {
  document.addEventListener('keydown', (event) => {
    if (
      event.key === 'Escape' &&
      !event.defaultPrevented &&
      !document.querySelector('dialog[open]')
    ) {
      window.parent.postMessage('wagerweave:demo-escape', '*');
    }
  });
}
const skinName = query.get('skin') ?? 'tropical-treats';
const root = createRoot(document.getElementById('root')!);

root.render(
  <main className="ww-game">
    <div className="ww-loading" role="status">
      Loading...
    </div>
  </main>,
);

void openSandbox()
  .then((sandbox) => {
    const game = sandbox?.session.offer.game || query.get('game') || 'tumble';
    if (
      game !== 'tumble' &&
      game !== 'plinko' &&
      game !== 'mines' &&
      game !== 'spire' &&
      game !== 'blackjack' &&
      game !== 'hilo'
    )
      throw new Error('This game is unavailable.');
    const offerSkin = game === 'tumble' ? prepareSandboxGame(sandbox) : undefined;
    root.render(
      <StrictMode>
        {game === 'plinko' ? (
          <PlinkoGame sandbox={sandbox} />
        ) : game === 'mines' ? (
          <MinesGame sandbox={sandbox} />
        ) : game === 'spire' ? (
          <SpireGame sandbox={sandbox} />
        ) : game === 'blackjack' || game === 'hilo' ? (
          <CardGame game={game} sandbox={sandbox} />
        ) : (
          <TumbleGame skinName={offerSkin ?? skinName} />
        )}
      </StrictMode>,
    );
  })
  .catch((error: unknown) =>
    root.render(
      <main className="ww-game">
        <div className="ww-load-error" role="alert">
          {error instanceof Error ? error.message : 'Could not open the game session.'}
        </div>
      </main>,
    ),
  );
