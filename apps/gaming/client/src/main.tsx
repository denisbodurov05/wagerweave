import { StrictMode, useEffect, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { GameLoadingScreen } from '@wagerweave/client-common/loading';
import { openSandbox, type SandboxAccount } from '@wagerweave/client-common/sandbox';
import { gameForLaunch } from './gameForLaunch';
import './style.css';

const query = new URLSearchParams(window.location.search);
const embeddedDemo = query.get('demo') === '1' && window.parent !== window;
const operatorLaunch = new URLSearchParams(window.location.hash.slice(1)).has('launch');
if (embeddedDemo) {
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
const root = createRoot(document.getElementById('root')!, {
  onUncaughtError: showStartupError,
});

function ClientFrame({ children }: { children: ReactNode }) {
  useEffect(() => {
    if (embeddedDemo) window.parent.postMessage('wagerweave:demo-mounted', '*');
  }, []);
  return children;
}

function render(content: ReactNode) {
  root.render(<ClientFrame>{content}</ClientFrame>);
}

function showStartupError(error: unknown) {
  const message = error instanceof Error ? error.message : 'The game could not start.';
  render(<GameLoadingScreen error={message} onRetry={() => window.location.reload()} />);
}

render(<GameLoadingScreen />);

async function loadGame(sandbox: SandboxAccount | null) {
  const game = gameForLaunch(query.get('game'), sandbox?.session.offer.game);
  switch (game) {
    case 'shell': {
      const { ShellGame } = await import('@wagerweave/shell-frontend');
      return <ShellGame sandbox={sandbox} />;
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

void openSandbox().then(
  (sandbox) =>
    loadGame(sandbox)
      .then((game) => render(<StrictMode>{game}</StrictMode>))
      .catch(showStartupError),
  (error: unknown) => {
    if (operatorLaunch) {
      render(
        <GameLoadingScreen error="The game session could not be opened. Open a new launch link from your operator." />,
      );
    } else {
      showStartupError(error);
    }
  },
);
