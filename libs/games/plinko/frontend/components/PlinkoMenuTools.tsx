import { useRef, useState } from 'react';
import { ChevronRight, History, Info, Settings, Volume2, VolumeX } from 'lucide-react';
import type { SandboxAccount } from '@wagerweave/frontend-runtime/sandbox';
import { PlinkoDialog } from './dialogs/PlinkoDialog';
import { PlinkoRoundHistory } from './dialogs/PlinkoRoundHistory';
import type { DemoRound } from '../model/rounds';
import type { PlinkoSound } from '../hooks/usePlinkoSound';

export function PlinkoMenuTools({
  sound,
  setSound,
  speed,
  speedLabel,
  cycleSpeed,
  onDialogChange,
  sandbox,
  demoHistory,
}: {
  sound: PlinkoSound;
  setSound: (sound: PlinkoSound) => void;
  speed: number;
  speedLabel: string;
  cycleSpeed: () => void;
  onDialogChange: (open: boolean) => void;
  sandbox: SandboxAccount | null;
  demoHistory: DemoRound[];
}) {
  const settings = useRef<HTMLDialogElement>(null);
  const rules = useRef<HTMLDialogElement>(null);
  const history = useRef<HTMLDialogElement>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const toggleSound = () => setSound({ ...sound, muted: !sound.muted });
  const closeDialog = () => onDialogChange(false);
  function openDialog(dialog: HTMLDialogElement | null) {
    if (!dialog) return;
    dialog.showModal();
    onDialogChange(true);
  }

  return (
    <>
      <div className="plinko-menu-tools" role="group" aria-label="Game options">
        <button
          type="button"
          aria-label={`Speed: ${speedLabel}`}
          title={`Speed: ${speedLabel}`}
          onClick={cycleSpeed}
        >
          <span className="plinko-speed-arrows" aria-hidden="true">
            {[0, 1, 2].map((arrow) => (
              <ChevronRight key={arrow} data-filled={arrow <= speed} />
            ))}
          </span>
        </button>
        <button
          type="button"
          aria-label={sound.muted ? 'Unmute' : 'Mute'}
          title={sound.muted ? 'Unmute' : 'Mute'}
          onClick={toggleSound}
        >
          {sound.muted ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
        </button>
        <button
          type="button"
          aria-label="Settings"
          title="Settings"
          onClick={() => openDialog(settings.current)}
        >
          <Settings aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Rules"
          title="Rules"
          onClick={() => openDialog(rules.current)}
        >
          <Info aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="History"
          title="Round history"
          onClick={() => {
            openDialog(history.current);
            setHistoryOpen(true);
          }}
        >
          <History aria-hidden="true" />
        </button>
      </div>
      <PlinkoDialog dialogRef={settings} title="Settings" onClose={closeDialog}>
        <div className="plinko-dialog-card">
          <label>
            <span className="plinko-volume-label">
              Sound effects volume <strong>{sound.volume}%</strong>
            </span>
            <input
              type="range"
              aria-label="Sound effects volume"
              min="0"
              max="100"
              value={sound.volume}
              onChange={(event) => setSound({ ...sound, volume: Number(event.target.value) })}
            />
          </label>
          <label className="plinko-mute-setting">
            <input type="checkbox" checked={sound.muted} onChange={toggleSound} />
            Mute sound
          </label>
        </div>
      </PlinkoDialog>
      <PlinkoDialog dialogRef={rules} title="Plinko Rules" onClose={closeDialog}>
        <div className="plinko-dialog-card">
          <h3>Drop and payout</h3>
          <p>
            Each ball costs the selected bet. Pegs send each ball left or right independently. The
            round payout is the sum of each ball’s bet multiplied by its landing bucket. Risk
            changes how spread out the payouts are. Every risk and line setting has a theoretical
            return of 96%.
          </p>
        </div>
        <div className="plinko-dialog-card">
          <h3>Auto Bet</h3>
          <p>
            Choose how many drops to play. Stop on Loss and Stop on Profit are optional and use the
            net result of the current run. Stop Auto Bet lets the current drop finish.
          </p>
        </div>
        <div className="plinko-dialog-card">
          <h3>Drop speed</h3>
          <p>The speed button changes how fast the ball moves on screen.</p>
        </div>
      </PlinkoDialog>
      <PlinkoDialog
        dialogRef={history}
        title="Round history"
        onClose={() => {
          setHistoryOpen(false);
          closeDialog();
        }}
      >
        {historyOpen && <PlinkoRoundHistory sandbox={sandbox} demoHistory={demoHistory} />}
      </PlinkoDialog>
    </>
  );
}
