import { Gem } from 'lucide-react';
import { Variant } from '@wagerweave/contracts/mines';
import type { SandboxAccount } from '@wagerweave/client-common/sandbox';
import { GameMenuTools } from '@wagerweave/client-common/reveal/components/GameMenuTools';
import { useRevealSound } from '@wagerweave/client-common/reveal/hooks/useRevealSound';
import { MinesScenery } from './components/MinesScenery';
import { MinesRules } from './components/MinesRules';
import { MinesControls } from './components/MinesControls';
import { MinesBoard } from './components/MinesBoard';
import { useMinesGame } from './hooks/useMinesGame';
import '@wagerweave/client-common/styles/raised-controls.css';
import '@wagerweave/client-common/reveal/styles/base.css';
import '@wagerweave/client-common/reveal/styles/controls.css';
import '@wagerweave/client-common/reveal/styles/raised-controls.css';
import './styles/mines.css';
export function MinesGame({ sandbox }: { sandbox: SandboxAccount | null }) {
  const { sound, setSound, unlock, play } = useRevealSound();
  const controller = useMinesGame(sandbox, play);
  return (
    <main className="mines-game casino-mines-game" aria-label="Casino Mines" data-game="mines">
      <MinesScenery />
      <span className="mines-mode spire-mode">{sandbox ? 'Sandbox' : 'Demo'}</span>
      <div className="mines-layout spire-layout casino-mines-layout">
        <div className="mines-menu raised-controls">
          <header className="mines-header spire-header">
            <span className="mines-title-mark">
              <Gem aria-hidden="true" />
            </span>
            <div>
              <h1>Casino Mines</h1>
            </div>
          </header>
          <GameMenuTools
            variant={Variant.CASINO}
            rules={<MinesRules />}
            rulesTitle="Mines rules"
            describeRound={(count) => `${count} ${count === 1 ? 'mine' : 'mines'}`}
            sound={sound}
            setSound={setSound}
            sandbox={sandbox}
          />
          <MinesControls controller={controller} unlock={unlock} />
        </div>
        <MinesBoard controller={controller} unlock={unlock} />
      </div>
    </main>
  );
}
