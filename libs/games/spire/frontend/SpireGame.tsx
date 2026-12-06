import { Variant } from '@wagerweave/contracts/mines';
import type { SandboxAccount } from '@wagerweave/client-common/sandbox';
import { GameMenuTools } from '@wagerweave/client-common/reveal/components/GameMenuTools';
import { useRevealSound } from '@wagerweave/client-common/reveal/hooks/useRevealSound';
import { SpireSky } from './components/SpireScenery';
import { SpireRules } from './components/SpireRules';
import { SpireControls } from './components/SpireControls';
import { SpireBoard } from './components/SpireBoard';
import { useSpireGame } from './hooks/useSpireGame';
import { spireLayout } from './model/spireRisk';
import moonSpireLogo from './assets/moon-spire-logo.svg';
import '@wagerweave/client-common/styles/raised-controls.css';
import '@wagerweave/client-common/reveal/styles/base.css';
import '@wagerweave/client-common/reveal/styles/controls.css';
import '@wagerweave/client-common/reveal/styles/raised-controls.css';
import './styles/spire.css';
export function SpireGame({ sandbox }: { sandbox: SandboxAccount | null }) {
  const { sound, setSound, unlock, play } = useRevealSound();
  const controller = useSpireGame(sandbox, play);
  return (
    <main className="mines-game spire-game" data-game="spire" aria-label="Moon Spire">
      <SpireSky />
      {sandbox && <span className="mines-mode spire-mode">Sandbox</span>}
      <div className="mines-layout spire-layout">
        <div className="mines-menu raised-controls">
          <header className="mines-header spire-header">
            <div>
              <h1>
                <img
                  className="spire-logo"
                  src={moonSpireLogo}
                  width="727"
                  height="97"
                  alt="Moon Spire"
                />
              </h1>
            </div>
          </header>
          <GameMenuTools
            variant={Variant.SPIRE}
            rules={<SpireRules />}
            rulesTitle="Moon Spire rules"
            describeRound={(count, risk) =>
              `${spireLayout(risk, count).safe} safe of ${spireLayout(risk, count).columns} paths per floor`
            }
            sound={sound}
            setSound={setSound}
            sandbox={sandbox}
          />
          <SpireControls controller={controller} unlock={unlock} />
        </div>
        <SpireBoard controller={controller} unlock={unlock} />
      </div>
    </main>
  );
}
