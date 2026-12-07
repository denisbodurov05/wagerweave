'use client';

import { useEffect, useRef, useState } from 'react';
import { GameLoadingScreen } from '@wagerweave/client-common/loading';
import { ArrowUpRight, Maximize2, Minimize2, Play, X } from 'lucide-react';
import { themes, type GameId, type ThemeKey } from '../data/games';
import { GameArt } from './GameArt';

export function GamePlayer({
  game,
  name,
  gameUrl,
  fixedTheme,
}: {
  game: GameId;
  name: string;
  gameUrl: string;
  fixedTheme?: ThemeKey;
}) {
  const [playing, setPlaying] = useState(false);
  const [startup, setStartup] = useState<'loading' | 'mounted' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const mounted = startup === 'mounted';
  const [expanded, setExpanded] = useState(false);
  const [selectedTheme, setSelectedTheme] = useState<ThemeKey>('blossom-bounty');
  const theme = fixedTheme ?? selectedTheme;
  const canChooseTheme = game === 'tumble' && !fixedTheme;
  const player = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const playButton = useRef<HTMLButtonElement>(null);
  const openButton = useRef<HTMLAnchorElement>(null);
  const fullscreenButton = useRef<HTMLButtonElement>(null);
  const nativeFullscreen = useRef(false);
  const url = new URL(gameUrl, 'https://wagerweave.invalid');
  url.searchParams.set('demo', '1');
  url.searchParams.set('game', game);
  if (game === 'tumble') url.searchParams.set('skin', theme);
  else url.searchParams.delete('skin');
  const demoUrl =
    gameUrl.startsWith('/') && !gameUrl.startsWith('//')
      ? `${url.pathname}${url.search}${url.hash}`
      : url.href;

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('play') === '1') setPlaying(true);
  }, []);

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      // The configured demo URL can redirect to the game host.
      if (event.source === frame.current?.contentWindow && event.data === 'wagerweave:demo-mounted')
        setStartup('mounted');
    }
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  useEffect(() => {
    if (!playing || startup !== 'loading') return;
    const timer = window.setTimeout(() => setStartup('failed'), 20_000);
    return () => window.clearTimeout(timer);
  }, [playing, startup, demoUrl, attempt]);

  useEffect(() => {
    if (!expanded || !player.current) return;
    const gameOrigin = new URL(demoUrl, window.location.href).origin;
    const inertSiblings: HTMLElement[] = [];
    for (
      let branch: HTMLElement | null = player.current;
      branch?.parentElement && branch !== document.body;
      branch = branch.parentElement
    ) {
      for (const sibling of branch.parentElement.children) {
        if (sibling !== branch && sibling instanceof HTMLElement && !sibling.inert) {
          sibling.inert = true;
          inertSiblings.push(sibling);
        }
      }
    }
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    fullscreenButton.current?.focus();
    const exitFallback = () => {
      if (document.fullscreenElement) return;
      setExpanded(false);
      fullscreenButton.current?.focus();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') exitFallback();
    };
    const onMessage = (event: MessageEvent) => {
      if (
        event.origin === gameOrigin &&
        event.source === frame.current?.contentWindow &&
        event.data === 'wagerweave:demo-escape'
      ) {
        exitFallback();
      }
    };
    document.addEventListener('keydown', onKey);
    window.addEventListener('message', onMessage);
    return () => {
      document.body.style.overflow = originalOverflow;
      for (const sibling of inertSiblings) sibling.inert = false;
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('message', onMessage);
    };
  }, [expanded, demoUrl]);

  useEffect(() => {
    const syncFullscreen = () => {
      if (document.fullscreenElement === player.current) nativeFullscreen.current = true;
      else if (nativeFullscreen.current) {
        nativeFullscreen.current = false;
        setExpanded(false);
        fullscreenButton.current?.focus();
      }
    };
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  async function toggleFullscreen() {
    if (expanded) {
      if (document.fullscreenElement === player.current) await document.exitFullscreen();
      setExpanded(false);
    } else {
      setExpanded(true);
      try {
        await player.current?.requestFullscreen?.();
      } catch {
        /* Keep the viewport-filling fallback. */
      }
    }
  }

  async function closeDemo() {
    if (document.fullscreenElement === player.current) await document.exitFullscreen();
    setExpanded(false);
    setPlaying(false);
    setStartup('loading');
    requestAnimationFrame(() => playButton.current?.focus());
  }

  return (
    <div className="demo-section" id="demo">
      {canChooseTheme && (
        <div className="theme-picker" role="group" aria-label="Tumble theme">
          {themes.map((option) => (
            <button
              key={option.key}
              type="button"
              aria-pressed={theme === option.key}
              onClick={() => {
                if (theme !== option.key) {
                  setSelectedTheme(option.key);
                  setStartup('loading');
                }
              }}
            >
              <span className={`theme-dot theme-${option.season.toLowerCase()}`} />
              <span>
                {option.name}
                <small>{option.season}</small>
              </span>
            </button>
          ))}
        </div>
      )}
      <div
        ref={player}
        className={`game-player${playing ? ' is-playing' : ''}${expanded ? ' is-expanded' : ''}`}
        role={expanded ? 'dialog' : undefined}
        aria-modal={expanded || undefined}
        aria-label={expanded ? `${name} demo` : undefined}
      >
        {expanded && (
          <span
            className="player-focus-guard"
            tabIndex={0}
            onFocus={() => (mounted ? frame.current : fullscreenButton.current)?.focus()}
          />
        )}
        <div className="player-toolbar">
          <span>
            <span className="status-dot" /> {name}
            <span className="player-demo-tag">Free demo</span>
          </span>
          <div>
            {playing && (
              <>
                <a
                  ref={openButton}
                  className="icon-button"
                  href={demoUrl}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Open demo in a new tab"
                >
                  <ArrowUpRight size={18} />
                </a>
                <button
                  ref={fullscreenButton}
                  className="icon-button"
                  type="button"
                  onClick={() => void toggleFullscreen()}
                  aria-label={expanded ? 'Exit fullscreen' : 'Enter fullscreen'}
                >
                  {expanded ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
                </button>
                <button
                  className="icon-button"
                  type="button"
                  onClick={() => void closeDemo()}
                  aria-label="Close demo"
                >
                  <X size={18} />
                </button>
              </>
            )}
            {!playing && <span className="player-hint">Virtual credits only</span>}
          </div>
        </div>
        <div className="player-stage">
          {playing ? (
            <>
              <iframe
                key={`${demoUrl}:${attempt}`}
                ref={frame}
                src={demoUrl}
                title={`${name}${canChooseTheme ? ` · ${themes.find((item) => item.key === theme)?.name}` : ''} demo`}
                allow="autoplay; fullscreen"
                allowFullScreen
                referrerPolicy="no-referrer"
                inert={!mounted}
              />
              {!mounted && (
                <div className="player-loading">
                  <GameLoadingScreen
                    error={startup === 'failed' ? 'The demo could not open.' : undefined}
                    onRetry={() => {
                      setStartup('loading');
                      setAttempt((current) => current + 1);
                    }}
                  />
                </div>
              )}
            </>
          ) : (
            <>
              <GameArt game={game} theme={theme} />
              <div className="player-cover">
                <h2>{name}</h2>
                <button
                  ref={playButton}
                  className="button button-primary"
                  type="button"
                  onClick={() => setPlaying(true)}
                >
                  <Play size={17} fill="currentColor" /> Play demo
                </button>
              </div>
            </>
          )}
        </div>
        {expanded && (
          <span
            className="player-focus-guard"
            tabIndex={0}
            onFocus={() => openButton.current?.focus()}
          />
        )}
      </div>
      <p className="demo-disclaimer">
        Demos use virtual credits and do not offer real-money wagering or prizes.
      </p>
    </div>
  );
}
