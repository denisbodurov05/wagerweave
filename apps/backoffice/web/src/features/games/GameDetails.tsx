import Link from 'next/link';
import { ArrowUpRight, Copy } from 'lucide-react';
import { useState } from 'react';
import type { allGames } from '../../lib/games';
import { scopedHref } from '../../lib/query';

export function GameDetails({ game }: { game: (typeof allGames)[number] }) {
  const [copied, setCopied] = useState(false);

  return (
    <aside className="game-detail" aria-label={`${game.name} details`}>
      <header>
        <h2>{game.name}</h2>
        <p>{game.type}</p>
      </header>
      <dl>
        <div>
          <dt>Game key</dt>
          <dd>
            <code>{game.id}</code>
            <button
              type="button"
              className="icon-button"
              aria-label="Copy game key"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(game.id);
                  setCopied(true);
                } catch {
                  setCopied(false);
                }
              }}
            >
              <Copy size={15} aria-hidden="true" />
            </button>
            {copied && <span role="status">Copied</span>}
          </dd>
        </div>
        {game.facts?.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
        {!game.artwork && (
          <div>
            <dt>Status</dt>
            <dd>Planned</dd>
          </div>
        )}
      </dl>
      {game.artwork && (
        <div className="game-actions">
          <Link className="button secondary" href={scopedHref('/offers', { game: game.id })}>
            View offers
          </Link>
          <Link className="button primary" href={scopedHref('/rounds', { game: game.id })}>
            View rounds <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
          <Link className="text-action" href={scopedHref('/promotions', { game: game.id })}>
            Promotions
          </Link>
          <Link className="text-action" href={scopedHref('/limits', { game: game.id })}>
            Limits
          </Link>
        </div>
      )}
    </aside>
  );
}
