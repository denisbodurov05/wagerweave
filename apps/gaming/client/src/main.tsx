import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { openSandbox, type SandboxAccount } from '@wagerweave/client-common/sandbox';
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
  <main className="client-startup">
    <p role="status">Loading game…</p>
  </main>,
);

async function loadGame(sandbox: SandboxAccount | null) {
  const game = gameForLaunch(query.get('game'), sandbox?.session.offer.game);
  switch (game) {
    case 'shell': {
      const { ShellGame } = await import('@wagerweave/shell-frontend');
      return <ShellGame />;
    }
    case 'plinko': {
      const { PlinkoGame } = await import('@wagerweave/plinko-frontend');
      return <PlinkoGame sandbox={sandbox} />;
    }
    case 'mines': {
      const { MinesGame } = await import('@wagerweave/mines-frontend');
      return <MinesGame sandbox={sandbox} />;
    }
    case 'spire': {
      const { SpireGame } = await import('@wagerweave/spire-frontend');
      return <SpireGame sandbox={sandbox} />;
    }
    case 'wheel': {
      const { WheelGame } = await import('@wagerweave/wheel-frontend');
      return <WheelGame sandbox={sandbox} />;
    }
    case 'blackjack':
    case 'hilo': {
      const { CardGame } = await import('@wagerweave/cards-frontend');
      return <CardGame game={game} sandbox={sandbox} />;
    }
    case 'tumble': {
      const { prepareSandboxGame, TumbleGame } = await import('@wagerweave/tumble-frontend');
      const offerSkin = prepareSandboxGame(sandbox);
      return <TumbleGame skinName={offerSkin ?? skinName} />;
    }
  }
}

void openSandbox()
  .then(loadGame)
  .then((game) => root.render(<StrictMode>{game}</StrictMode>))
  .catch((error: unknown) =>
    root.render(
      <main className="client-startup">
        <p role="alert">
          {error instanceof Error ? error.message : 'Could not open the game session.'}
        </p>
      </main>,
    ),
  );
