import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { FastForward, Square } from 'lucide-react';
import { Application } from 'pixi.js';
import { loadSkin, resolveSkin } from '@wagerweave/frontend-runtime/skin/loader';
import { loadTextures } from '@wagerweave/frontend-runtime/assets';
import type { SkinManifest, SpriteLayout } from '@wagerweave/frontend-runtime/skin';
import { Scene } from './renderer/Scene';
import { GameControls } from './components/GameControls';
import { FreeSpinsCounter } from './components/FreeSpinsCounter';
import { dollars, type SandboxAccount } from '@wagerweave/frontend-runtime/sandbox';
import { useGame } from './store/game';
import './game.css';

const enabledButton = 'button:not(:disabled):not([aria-disabled="true"])';

function RoundStatusControls({ stopReplay }: { stopReplay: () => void }) {
  const sandbox = useGame((s) => s.sandbox);
  const busy = useGame((s) => !s.ready || s.phase !== 'idle' || !!s.prompt);
  const pending = useGame((s) => s.pendingSandboxRound);
  const replaying = useGame((s) => s.replaying);
  if (!sandbox && !replaying) return null;
  return (
    <div className="ww-round-status">
      <span role="status">
        {replaying && <FastForward aria-hidden="true" />}
        {replaying ? 'Playing replay' : 'Sandbox'}
      </span>
      {replaying && (
        <button
          type="button"
          className="ww-stop-replay"
          aria-label="Stop replay"
          title="Stop replay"
          onClick={stopReplay}
        >
          <Square aria-hidden="true" />
        </button>
      )}
      {pending && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void useGame.getState().resumeSandboxRound()}
        >
          Check pending round
        </button>
      )}
    </div>
  );
}

export function prepareSandboxGame(sandbox: SandboxAccount | null) {
  if (!sandbox) return undefined;
  useGame.setState({
    sandbox,
    betAmount: sandbox.bets.includes(1) ? 1 : sandbox.bets[0],
    credits: dollars(sandbox.session.balanceMinor),
    pendingSandboxRound: sandbox.hasPending(),
  });
  return sandbox.session.offer.skin;
}

export function TumbleGame({ skinName = 'tropical-treats' }: { skinName?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const winOverlay = useRef<HTMLDivElement>(null);
  const scene = useRef<Scene | null>(null);
  const disposeScene = useRef<(() => void) | null>(null);
  const [sceneVersion, setSceneVersion] = useState(0);
  const [skin, setSkin] = useState<SkinManifest | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const result = useGame((state) => state.lastResult);
  const phase = useGame((state) => state.phase);
  const ready = useGame((state) => state.ready);
  const sandbox = useGame((state) => state.sandbox);
  const currentSkin = useGame((state) => state.playbackSkin) ?? skinName;
  const [viewport, setViewport] = useState({
    width: window.innerWidth,
    height: window.innerHeight,
  });

  useEffect(() => {
    const abort = new AbortController();
    let disposed = false;
    let current: Scene | null = null;
    let observer: ResizeObserver | undefined;
    const element = host.current;
    const overlay = winOverlay.current;
    if (!element || !overlay) return;
    void (async () => {
      let app: Application | undefined;
      try {
        const base = await loadSkin(currentSkin, abort.signal);
        if (disposed) return;
        document.title = `${base.meta.title ?? base.meta.name} | Wagerweave ${sandbox ? 'Sandbox' : 'Demo'}`;
        const resolved = resolveSkin(base, element.clientWidth, element.clientHeight);
        const textures = await loadTextures(resolved, currentSkin);
        if (disposed) return;
        app = new Application();
        await app.init({
          width: element.clientWidth,
          height: element.clientHeight,
          backgroundColor: resolved.theme.background,
          antialias: true,
          resolution: Math.min(window.devicePixelRatio || 1, 2),
          autoDensity: true,
        });
        if (disposed) {
          app.destroy(true);
          return;
        }
        app.canvas.setAttribute('aria-label', 'Tumble game board');
        element.appendChild(app.canvas);
        current = new Scene(app, resolved, textures, currentSkin, overlay);
        scene.current = current;
        const resize = () => {
          const width = element.clientWidth,
            height = element.clientHeight;
          const next = resolveSkin(base, width, height);
          current?.resize(width, height, next);
          setSkin(next);
          setViewport({ width, height });
        };
        resize();
        observer = new ResizeObserver(resize);
        observer.observe(element);
        setLoadError(null);
        useGame.setState({ ready: true, skinName: currentSkin });
      } catch (error) {
        if (!disposed) {
          app?.destroy(true);
          const message = error instanceof Error ? error.message : 'Could not initialize game';
          if (currentSkin !== skinName) useGame.getState().finishPlayback(message);
          else setLoadError(message);
        }
      }
    })();
    const dispose = () => {
      if (disposed) return;
      disposed = true;
      abort.abort();
      observer?.disconnect();
      current?.destroy();
      scene.current = null;
      disposeScene.current = null;
      useGame.getState().setReady(false);
      useGame.getState().setAutoplay(0);
      useGame.getState().setPrompt(null);
      useGame.getState().setFreeSpinsRemaining(null);
    };
    disposeScene.current = dispose;
    return dispose;
  }, [currentSkin, skinName, sandbox, sceneVersion]);

  useEffect(() => {
    if (result && ready && scene.current && phase === 'playing') void scene.current.play(result);
  }, [phase, result, ready]);

  const artwork = (cfg: SpriteLayout | undefined) => scene.current?.artwork(cfg);
  const stopReplay = () => {
    const game = useGame.getState();
    if (!game.replaying) return;
    disposeScene.current?.();
    game.finishPlayback();
    setSceneVersion((version) => version + 1);
  };

  return (
    <main
      className="ww-game"
      data-skin={skin?.meta.name}
      data-sandbox={sandbox ? 'true' : undefined}
      onClickCapture={(event) => {
        if (event.target instanceof Element && event.target.closest(enabledButton))
          scene.current?.sound('controls.click');
      }}
      onPointerOver={(event) => {
        if (event.pointerType !== 'mouse' || !(event.target instanceof Element)) return;
        const button = event.target.closest(enabledButton);
        if (
          button &&
          !(event.relatedTarget instanceof Node && button.contains(event.relatedTarget))
        )
          scene.current?.sound('controls.hover');
      }}
      style={
        {
          background: skin?.theme.background,
          fontFamily: skin?.theme.font?.family,
          '--ww-text': skin?.theme.font?.color,
          '--ww-surface': skin?.theme.ui?.surface,
          '--ww-border': skin?.theme.ui?.border,
          '--ww-accent': skin?.theme.ui?.accent,
          '--ww-on-accent': skin?.theme.ui?.onAccent,
        } as CSSProperties
      }
    >
      <div ref={host} className="ww-canvas" />
      {skin && <FreeSpinsCounter skin={skin} viewport={viewport} artwork={artwork} />}
      {!skin && !loadError && (
        <div className="ww-loading" role="status">
          Loading...
        </div>
      )}
      {loadError && (
        <div className="ww-load-error" role="alert">
          {loadError}
        </div>
      )}
      {skin && <GameControls skin={skin} viewport={viewport} artwork={artwork} />}
      <div ref={winOverlay} className="ww-win-overlay" aria-hidden="true" />
      {skin && <RoundStatusControls stopReplay={stopReplay} />}
    </main>
  );
}
