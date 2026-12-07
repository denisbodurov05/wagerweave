import type { ReactNode } from 'react';
import { GameLoadingScreen } from './GameLoadingScreen';

export function GameStartup({
  ready,
  error,
  children,
}: {
  ready: boolean;
  error?: string;
  children: ReactNode;
}) {
  return (
    <>
      <div className="game-startup-content" inert={!ready}>
        {children}
      </div>
      {!ready && (
        <div className="game-startup-overlay">
          <GameLoadingScreen error={error} onRetry={() => window.location.reload()} />
        </div>
      )}
    </>
  );
}
