import Link from 'next/link';
import { CirclePlay, Coins, Copy, Gift, Shield } from 'lucide-react';
import { useState } from 'react';
import type { Game } from '../../lib/games';
import { scopedHref } from '../../lib/query';

const gameActions = [
  { href: '/offers', label: 'Offers', icon: Coins },
  { href: '/rounds', label: 'Rounds', icon: CirclePlay },
  { href: '/promotions', label: 'Promotions', icon: Gift },
  { href: '/limits', label: 'Limits', icon: Shield },
];

export function GameDetails({ game }: { game: Game }) {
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
        <nav className="game-actions" aria-label="Game actions">
          {gameActions.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              className="button secondary"
              href={scopedHref(href, { game: game.id })}
            >
              <Icon size={16} aria-hidden="true" />
              {label}
            </Link>
          ))}
        </nav>
      )}
    </aside>
  );
}
