import { useId, useRef, useState, type ReactNode } from 'react';
import { History, Info, Settings, Volume2, VolumeX, X } from 'lucide-react';
import { Variant, type SpireRisk } from '@wagerweave/contracts/mines';
import type { SandboxAccount } from '../../sandbox';
import type { useRevealSound } from '../hooks/useRevealSound';
import { RoundHistory } from './dialogs/RoundHistory';
import { SoundSettings } from './dialogs/SoundSettings';

type Panel = 'Settings' | 'Rules' | 'Round history';

export function GameMenuTools({
  sound,
  setSound,
  sandbox,
  variant,
  rules,
  rulesTitle,
  describeRound,
}: {
  sandbox: SandboxAccount | null;
  variant: Variant;
  rules: ReactNode;
  rulesTitle: string;
  describeRound: (count: number, risk?: SpireRisk) => string;
} & Pick<ReturnType<typeof useRevealSound>, 'sound' | 'setSound'>) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [panel, setPanel] = useState<Panel | null>(null);
  const soundLabel = sound.muted ? 'Unmute' : 'Mute';
  const toggleSound = () => setSound((current) => ({ ...current, muted: !current.muted }));

  function openPanel(next: Panel) {
    setPanel(next);
    dialog.current?.showModal();
  }

  return (
    <>
      <div className="mines-menu-tools" role="group" aria-label="Game options">
        <button type="button" aria-label={soundLabel} title={soundLabel} onClick={toggleSound}>
          {sound.muted ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
        </button>
        <button
          type="button"
          aria-label="Settings"
          title="Settings"
          aria-haspopup="dialog"
          onClick={() => openPanel('Settings')}
        >
          <Settings aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Rules"
          title="Rules"
          aria-haspopup="dialog"
          onClick={() => openPanel('Rules')}
        >
          <Info aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="History"
          title="Round history"
          aria-haspopup="dialog"
          onClick={() => openPanel('Round history')}
        >
          <History aria-hidden="true" />
        </button>
      </div>
      <dialog
        ref={dialog}
        className="mines-dialog"
        aria-labelledby={titleId}
        onClose={() => setPanel(null)}
      >
        <header className="mines-dialog-heading">
          <h2 id={titleId}>{panel === 'Rules' ? rulesTitle : panel}</h2>
          <form method="dialog">
            <button type="submit" aria-label="Close" title="Close">
              <X aria-hidden="true" />
            </button>
          </form>
        </header>
        <div className="mines-dialog-body">
          {panel === 'Settings' && <SoundSettings sound={sound} setSound={setSound} />}
          {panel === 'Rules' && rules}
          {panel === 'Round history' && (
            <RoundHistory sandbox={sandbox} variant={variant} describeRound={describeRound} />
          )}
        </div>
      </dialog>
    </>
  );
}
