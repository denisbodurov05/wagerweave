import '@wagerweave/cards-frontend/table-surface.css';
import { WheelArt } from '@wagerweave/wheel-frontend/art';
import type { GameId, ThemeKey } from '../data/games';

const banners = {
  tumble: 'blossom-bounty',
  plinko: 'plinko',
  mines: 'casino-mines',
  spire: 'moon-spire',
  shell: 'shell',
} satisfies Record<Exclude<GameId, 'blackjack' | 'hilo' | 'wheel'>, string>;

const themeLogoHeights = {
  'blossom-bounty': 239,
  'tropical-treats': 241,
  'harvest-haven': 252,
  'frosted-feast': 246,
} satisfies Record<ThemeKey, number>;

export function GameArt({
  game,
  theme = 'blossom-bounty',
  branded = false,
  eager = false,
}: {
  game: GameId;
  theme?: ThemeKey;
  branded?: boolean;
  eager?: boolean;
}) {
  const seasonalPreview = game === 'tumble' && theme !== 'blossom-bounty';
  const cardGame = game === 'blackjack' || game === 'hilo';
  const banner =
    cardGame || game === 'wheel'
      ? undefined
      : seasonalPreview
        ? `/images/${theme}.webp`
        : `/images/banners/${banners[game]}.webp`;

  return (
    <div
      className={`game-art art-${game}`}
      data-card-table={cardGame ? game : undefined}
      aria-hidden="true"
    >
      {banner && (
        <img
          className="banner-image"
          src={banner}
          alt=""
          loading={eager ? 'eager' : 'lazy'}
          fetchPriority={eager ? 'high' : undefined}
        />
      )}
      {game === 'wheel' && <WheelArt branded={branded} eager={eager} />}
      {branded && game === 'tumble' && (
        <img
          className="banner-logo tumble-game-logo"
          src={`/images/${theme}-logo.webp`}
          width="800"
          height={themeLogoHeights[theme]}
          alt=""
        />
      )}
      {branded && game === 'plinko' && (
        <span className="plinko-game-logo">
          Pl<span>i</span>nko
        </span>
      )}
      {branded && game === 'spire' && (
        <img
          className="banner-logo spire-game-logo"
          src="/images/moon-spire-logo.svg"
          width="727"
          height="97"
          alt=""
        />
      )}
      {cardGame && (
        <>
          {branded && (
            <span className="card-banner-title">{game === 'blackjack' ? 'Blackjack' : 'HiLo'}</span>
          )}
          <div className="card-banner-hand">
            <span>{game === 'blackjack' ? 'A♠' : '7♣'}</span>
            <span>{game === 'blackjack' ? 'K♥' : 'Q♦'}</span>
          </div>
        </>
      )}
    </div>
  );
}
