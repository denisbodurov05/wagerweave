import { useCallback, useEffect, useState } from 'react';
import { Info, Minus, Plus, RotateCw, Settings, Volume2, VolumeX } from 'lucide-react';
import type { SkinManifest } from '@wagerweave/frontend-runtime/skin';
import { t } from '@wagerweave/frontend-runtime/i18n';
import { adjacentBet, useGame } from '../store/game';
import { controlStyle, placeStage } from '../renderer/layout';
import { ControlButton, type Artwork } from './ControlButton';
import { Readouts } from './Readouts';
import { SidePanels } from './SidePanels';
import { GameSettings } from './GameSettings';
import { FeatureDialog } from './FeatureDialog';
import { Dialog } from './Dialog';
import { Rules } from './Rules';
import { RoundHistory } from './RoundHistory';

type Menu = 'settings' | 'rules' | 'autoplay' | 'history' | null;
export function GameControls({
  skin,
  viewport,
  artwork,
}: {
  skin: SkinManifest;
  viewport: { width: number; height: number };
  artwork: Artwork;
}) {
  const [menu, setMenu] = useState<Menu>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const [autoCount, setAutoCount] = useState(10);
  const phase = useGame((s) => s.phase),
    ready = useGame((s) => s.ready),
    muted = useGame((s) => s.audioMix.muted);
  const bet = useGame((s) => s.betAmount);
  const sandbox = useGame((s) => s.sandbox);
  const pending = useGame((s) => s.pendingSandboxRound);
  const replaying = useGame((s) => s.replaying);
  const lowerBet = adjacentBet(bet, -1, sandbox?.bets);
  const higherBet = adjacentBet(bet, 1, sandbox?.bets);
  const autoplay = useGame((s) => s.autoplay),
    prompt = useGame((s) => s.prompt),
    error = useGame((s) => s.error);
  const controls = skin.layout.ui?.controls;
  const compact = skin.canvas.width < 760;
  const stage = placeStage(skin, viewport.width, viewport.height);
  const dock = skin.layout.ui?.dock;
  const dockArt = artwork(dock);
  const paused = pending || sandbox?.session.offer.enabled === false;
  const busy = phase !== 'idle' || !ready || paused;
  useEffect(() => {
    if (!autoplay || busy || prompt || menu || error) return;
    const timer = setTimeout(() => {
      void useGame.getState().spin();
    }, 400);
    return () => clearTimeout(timer);
  }, [autoplay, busy, prompt, menu, error]);

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (
        event.code !== 'Space' ||
        event.repeat ||
        document.querySelector('dialog[open]') ||
        /INPUT|SELECT|TEXTAREA|BUTTON/.test((event.target as HTMLElement).tagName)
      )
        return;
      event.preventDefault();
      void useGame.getState().spin();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  const closePrompt = useCallback(() => useGame.getState().setPrompt(null), []);
  const configButton = (
    id: keyof NonNullable<typeof controls>,
    label: string,
    icon: React.ReactNode,
    action: () => void,
    fallback: Parameters<typeof controlStyle>[1],
    disabled = false,
  ) => {
    const cfg = controls?.[id];
    if (typeof cfg === 'number') return null;
    return (
      <ControlButton
        className={`ww-control ww-${id}`}
        label={label}
        art={artwork(cfg)}
        aria-pressed={id === 'sound' ? muted : id === 'autoplay' ? autoplay > 0 : undefined}
        overlay={
          id === 'sound' && muted ? (
            <span className="ww-muted-mark" aria-hidden="true" />
          ) : id === 'autoplay' && autoplay > 0 ? (
            <span className="ww-autoplay-status">STOP ({autoplay})</span>
          ) : undefined
        }
        style={
          compact && ['sound', 'settings', 'rules'].includes(id)
            ? { position: 'relative', width: 44, height: 44 }
            : controlStyle(cfg, fallback, { x: controls?.x ?? 0, y: controls?.y ?? 0 })
        }
        disabled={disabled}
        onClick={action}
      >
        {icon}
      </ControlButton>
    );
  };

  const utilities = (
    <>
      {configButton(
        'sound',
        muted ? 'Unmute' : 'Mute',
        muted ? <VolumeX /> : <Volume2 />,
        () => useGame.getState().setMuted(!muted),
        { anchor: 'bottomLeft', left: 28, bottom: 36, width: 30, height: 30 },
      )}
      {configButton('settings', t('controls.settings'), <Settings />, () => setMenu('settings'), {
        anchor: 'bottomLeft',
        left: 28,
        bottom: 80,
        width: 30,
        height: 30,
      })}
      {configButton('rules', t('controls.rules'), <Info />, () => setMenu('rules'), {
        anchor: 'bottomLeft',
        left: 75,
        bottom: 58,
        width: 46,
        height: 46,
      })}
    </>
  );

  return (
    <>
      <div
        className="ww-hud"
        style={{
          left: stage.x,
          top: stage.y,
          width: skin.canvas.width,
          height: skin.canvas.height,
          transform: `scale(${stage.scale})`,
        }}
      >
        {dockArt && (
          <div className="ww-dock" aria-hidden="true" style={controlStyle(dock, {})}>
            <img className="ww-control-art" src={dockArt} alt="" draggable={false} />
            {dock?.dividers?.map((left) => (
              <span key={left} className="ww-dock-divider" style={{ left: `${left}%` }} />
            ))}
          </div>
        )}
        <SidePanels skin={skin} viewport={skin.canvas} artwork={artwork} />
        <Readouts skin={skin} />
        <nav className="ww-controls" aria-label="Game controls">
          {configButton(
            'spin',
            t('controls.spin'),
            <RotateCw />,
            () => {
              void useGame.getState().spin();
            },
            { anchor: 'bottomRight', right: 126, bottom: 82, width: 110, height: 110 },
            busy,
          )}
          {configButton(
            'betDecrease',
            'Decrease bet',
            <Minus />,
            () => lowerBet !== undefined && useGame.getState().setBet(lowerBet),
            { anchor: 'bottomRight', right: 216, bottom: 82, width: 50, height: 50 },
            busy || lowerBet === undefined,
          )}
          {configButton(
            'betIncrease',
            'Increase bet',
            <Plus />,
            () => higherBet !== undefined && useGame.getState().setBet(higherBet),
            { anchor: 'bottomRight', right: 36, bottom: 82, width: 50, height: 50 },
            busy || higherBet === undefined,
          )}
          {configButton(
            'autoplay',
            autoplay ? `Stop autoplay (${autoplay})` : t('controls.autoplay'),
            <span>{autoplay ? `STOP (${autoplay})` : 'AUTOPLAY'}</span>,
            () => {
              if (autoplay) useGame.getState().setAutoplay(0);
              else setMenu('autoplay');
            },
            { anchor: 'bottomRight', right: 126, bottom: 24, width: 108, height: 28 },
            !ready || paused || replaying,
          )}
          {!compact && utilities}
        </nav>
      </div>
      {compact && (
        <nav className="ww-utility-controls" aria-label="Utility controls">
          {utilities}
        </nav>
      )}
      {error && (
        <div className="ww-error" role="alert">
          {error}
          <button type="button" onClick={() => useGame.getState().clearError()}>
            Dismiss
          </button>
        </div>
      )}
      {menu === 'history' && !prompt && <RoundHistory close={closeMenu} />}
      {menu && menu !== 'history' && !prompt && (
        <Dialog
          title={menu === 'settings' ? 'Settings' : menu === 'rules' ? 'Game Rules' : 'Autoplay'}
          close={closeMenu}
          className={menu === 'autoplay' ? '' : `ww-menu-dialog ww-${menu}-dialog`}
        >
          {menu === 'settings' && (
            <GameSettings
              openHistory={() => {
                useGame.getState().setAutoplay(0);
                setMenu('history');
              }}
            />
          )}
          {menu === 'rules' && <Rules skin={skin} artwork={artwork} />}
          {menu === 'autoplay' && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                useGame.getState().setAutoplay(autoCount);
                setMenu(null);
              }}
            >
              <label className="ww-setting">
                Rounds
                <select value={autoCount} onChange={(e) => setAutoCount(Number(e.target.value))}>
                  {[10, 25, 50, 100].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
              <button className="ww-primary" type="submit">
                Start
              </button>
            </form>
          )}
        </Dialog>
      )}
      {prompt && (
        <FeatureDialog
          key={prompt.kind}
          prompt={prompt}
          skin={skin}
          artwork={artwork}
          close={closePrompt}
          autoClose={replaying && prompt.kind === 'freeSpinsOutro'}
          buy={() => {
            closePrompt();
            void useGame.getState().spin('FeatureSpin');
          }}
        />
      )}
    </>
  );
}
