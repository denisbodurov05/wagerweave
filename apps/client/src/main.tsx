import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { prepareSandboxGame, TumbleGame } from '@wagerweave/tumble-frontend';
import './style.css';

const skinName = new URLSearchParams(window.location.search).get('skin') ?? 'tropical-treats';
const root = createRoot(document.getElementById('root')!);

root.render(
  <main className="ww-game">
    <div className="ww-loading" role="status">
      Loading...
    </div>
  </main>,
);

void prepareSandboxGame()
  .then((offerSkin) =>
    root.render(
      <StrictMode>
        <TumbleGame skinName={offerSkin ?? skinName} />
      </StrictMode>,
    ),
  )
  .catch((error: unknown) =>
    root.render(
      <main className="ww-game">
        <div className="ww-load-error" role="alert">
          {error instanceof Error ? error.message : 'Could not open the game session.'}
        </div>
      </main>,
    ),
  );
