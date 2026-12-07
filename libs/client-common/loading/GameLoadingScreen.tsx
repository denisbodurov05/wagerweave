import './loading.css';

export function GameLoadingScreen({ error, onRetry }: { error?: string; onRetry?: () => void }) {
  return (
    <div className="game-loading">
      <div className="game-loading-content">
        <span className="game-loading-logo" role="img" aria-label="Wagerweave" />
        {error ? (
          <>
            <p role="alert">{error}</p>
            {onRetry && (
              <button type="button" onClick={onRetry}>
                Retry
              </button>
            )}
          </>
        ) : (
          <p role="status">Loading game…</p>
        )}
      </div>
    </div>
  );
}
