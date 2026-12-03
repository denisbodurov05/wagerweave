import { Maximize, Minimize } from 'lucide-react';
import { StrictMode, useEffect, useRef, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

function OperatorSandbox() {
  const [launchUrl, setLaunchUrl] = useState<string>();
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState<string>();
  const [view, setView] = useState<'fullscreen' | 'expanded'>();
  const preview = useRef<HTMLElement>(null);

  useEffect(() => {
    function syncFullscreen() {
      const active = preview.current && document.fullscreenElement === preview.current;
      setView((current) =>
        active ? 'fullscreen' : current === 'fullscreen' ? undefined : current,
      );
    }
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  useEffect(() => {
    if (view !== 'expanded') return;
    function closeExpanded(event: KeyboardEvent) {
      if (event.key === 'Escape') setView(undefined);
    }
    document.addEventListener('keydown', closeExpanded);
    return () => document.removeEventListener('keydown', closeExpanded);
  }, [view]);

  async function toggleFullscreen() {
    const frame = preview.current;
    if (!frame) return;
    if (document.fullscreenElement === frame) {
      await document.exitFullscreen();
      return;
    }
    if (view === 'expanded') {
      setView(undefined);
      return;
    }
    if (document.fullscreenEnabled && frame.requestFullscreen) {
      try {
        await frame.requestFullscreen();
        return;
      } catch {
        // The browser or embedding page may block native fullscreen.
      }
    }
    setView('expanded');
  }

  async function launch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (launching) return;

    const fields = new FormData(event.currentTarget);
    const offerKey = String(fields.get('offerKey') ?? '').trim();
    const playerReference = String(fields.get('playerReference') ?? '').trim();
    if (!offerKey || !playerReference) {
      setError('Enter an offer key and a player reference.');
      return;
    }

    setError(undefined);
    setLaunching(true);
    try {
      const response = await fetch('/api/launches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ offerKey, playerReference }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new Error('The mock operator rejected the launch.');

      const { launchUrl: issuedUrl } = await response.json();
      const url = new URL(issuedUrl);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        throw new Error('The mock operator returned an invalid game URL.');
      }
      setLaunchUrl(url.href);
    } catch {
      setError('Could not launch the game. Check the mock operator and the published offer key.');
    } finally {
      setLaunching(false);
    }
  }

  return (
    <main>
      <div inert={!!view}>
        <p className="eyebrow">Wagerweave · QA Lobby</p>
        <h1>Operator Sandbox</h1>
        <p>Launch a published game for a test player and play with virtual credits.</p>
        <form onSubmit={launch}>
          <label>
            Offer key
            <input name="offerKey" defaultValue="blossom" required />
          </label>
          <label>
            Player reference
            <input name="playerReference" defaultValue="local-player" required />
          </label>
          <button type="submit" disabled={launching}>
            {launching ? 'Launching…' : 'Launch game'}
          </button>
        </form>
        {error && <p role="alert">{error}</p>}
      </div>
      {launchUrl && (
        <section
          ref={preview}
          className="sandbox-preview"
          aria-label="Game preview"
          data-expanded={view === 'expanded' ? '' : undefined}
          role={view === 'expanded' ? 'dialog' : undefined}
          aria-modal={view === 'expanded' ? true : undefined}
        >
          <div className="sandbox-preview-toolbar">
            <button type="button" onClick={() => void toggleFullscreen()}>
              {view ? <Minimize aria-hidden="true" /> : <Maximize aria-hidden="true" />}
              {view ? 'Exit full screen' : 'Full screen'}
            </button>
          </div>
          <iframe
            key={launchUrl}
            src={launchUrl}
            title="Sandbox game"
            allow="autoplay; fullscreen"
            referrerPolicy="no-referrer"
          />
        </section>
      )}
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <OperatorSandbox />
  </StrictMode>,
);
