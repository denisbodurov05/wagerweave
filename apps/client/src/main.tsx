import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { prepareSandboxGame, TumbleGame } from '@wagerweave/tumble-frontend';
import { PlinkoGame } from '@wagerweave/plinko-frontend';
import { openSandbox } from '@wagerweave/frontend-runtime/sandbox';
import './style.css';

const query = new URLSearchParams(window.location.search);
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
    if (game !== 'tumble' && game !== 'plinko') throw new Error('This game is unavailable.');
    const offerSkin = game === 'tumble' ? prepareSandboxGame(sandbox) : undefined;
    root.render(
      <StrictMode>
        {game === 'plinko' ? (
          <PlinkoGame sandbox={sandbox} />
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
