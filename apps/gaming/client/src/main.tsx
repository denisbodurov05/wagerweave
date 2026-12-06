import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { CardGame } from '@wagerweave/cards-frontend';
import { prepareSandboxGame, TumbleGame } from '@wagerweave/tumble-frontend';
import { PlinkoGame } from '@wagerweave/plinko-frontend';
import { MinesGame } from '@wagerweave/mines-frontend';
import { SpireGame } from '@wagerweave/spire-frontend';
import { WheelGame } from '@wagerweave/wheel-frontend';
import { openSandbox } from '@wagerweave/client-common/sandbox';
import { gameForLaunch } from './gameForLaunch';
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
  .then(async (sandbox) => {
    const game = gameForLaunch(query.get('game'), sandbox?.session.offer.game);
    if (game === 'shell') {
      const { ShellGame } = await import('@wagerweave/shell-frontend');
      root.render(
        <StrictMode>
          <ShellGame />
        </StrictMode>,
      );
      return;
    }
    const offerSkin = game === 'tumble' ? prepareSandboxGame(sandbox) : undefined;
    root.render(
      <StrictMode>
        {game === 'plinko' ? (
          <PlinkoGame sandbox={sandbox} />
        ) : game === 'wheel' ? (
          <WheelGame sandbox={sandbox} />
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
