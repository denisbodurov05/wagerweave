import { useEffect, useState, useSyncExternalStore } from 'react';
import { GameLoadingScreen } from '@wagerweave/client-common/loading';
import type { SandboxAccount } from '@wagerweave/client-common/sandbox';
import { PlinkoBoard } from './components/PlinkoBoard';
import { PlinkoControls } from './components/PlinkoControls';
import { PlinkoMenuTools } from './components/PlinkoMenuTools';
import { usePlinkoRounds } from './hooks/usePlinkoRounds';
import { usePlinkoSound } from './hooks/usePlinkoSound';
import '@wagerweave/client-common/styles/raised-controls.css';
import './styles/plinko.css';

const speeds = [
  { label: 'Normal', rate: 0.5 },
  { label: 'Quick', rate: 1.65 },
  { label: 'Turbo', rate: 2.5 },
] as const;

const mobileQuery = '(max-width: 640px)';

function isMobileLayout() {
  return window.matchMedia(mobileQuery).matches;
}

function subscribeToLayout(change: () => void) {
  const media = window.matchMedia(mobileQuery);
  media.addEventListener('change', change);
  return () => media.removeEventListener('change', change);
}

export function PlinkoGame({ sandbox }: { sandbox: SandboxAccount | null }) {
  const { sound, setSound, unlock, play } = usePlinkoSound();
  const mobile = useSyncExternalStore(subscribeToLayout, isMobileLayout);
  const [speed, setSpeed] = useState(0);
  const [speedNotice, setSpeedNotice] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);

  const {
    board,
    playable,
    startupError,
    outcome,
    landed,
    onBallsLand,
    onLand,
    demoHistory,
    controls,
  } = usePlinkoRounds({ sandbox, dialogOpen, unlock, play });

  useEffect(() => {
    document.title = 'Plinko | Wagerweave';
  }, []);

  useEffect(() => {
    if (!speedNotice) return;
    const timeout = window.setTimeout(() => setSpeedNotice(''), 900);
    return () => window.clearTimeout(timeout);
  }, [speedNotice]);

  function cycleSpeed() {
    const next = (speed + 1) % speeds.length;
    setSpeed(next);
    setSpeedNotice(speeds[next].label);
  }

  if (!board || !playable) {
    return <GameLoadingScreen error={startupError} onRetry={() => window.location.reload()} />;
  }

  return (
    <main
      className="plinko-game"
      aria-label="Plinko"
      data-game="plinko"
      data-sandbox={sandbox ? 'true' : undefined}
    >
      <aside className="plinko-sidebar raised-controls" aria-label="Drop controls">
        <PlinkoMenuTools
          sound={sound}
          setSound={setSound}
          speed={speed}
          speedLabel={speeds[speed].label}
          cycleSpeed={cycleSpeed}
          onDialogChange={setDialogOpen}
          sandbox={sandbox}
          demoHistory={demoHistory}
        />
        <PlinkoControls mobile={mobile} authenticated={!!sandbox} controls={controls} />
      </aside>
      <div className="plinko-stage">
        <div className="plinko-scenery" aria-hidden="true">
          {Array.from({ length: 5 }, (_, index) => (
            <span key={index} className="plinko-bubble" />
          ))}
        </div>
        <PlinkoBoard
          board={outcome?.board ?? board}
          outcome={outcome}
          landed={landed}
          speed={speeds[speed].rate}
          onBallsLand={onBallsLand}
          onLand={onLand}
        />
        <div className="plinko-speed-notice" role="status">
          {speedNotice && (
            <span>
              {speedNotice} <small>SPEED</small>
            </span>
          )}
        </div>
      </div>
    </main>
  );
}
