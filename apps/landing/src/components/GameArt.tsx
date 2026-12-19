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
  featured = false,
}: {
  game: GameId;
  theme?: ThemeKey;
  branded?: boolean;
  featured?: boolean;
}) {
  const seasonalPreview = game === 'tumble' && theme !== 'blossom-bounty';
  const titled =
    branded && (game === 'mines' || game === 'shell' || game === 'blackjack' || game === 'hilo');
  const cardGame = !branded && (game === 'blackjack' || game === 'hilo');
  const banner = titled
    ? `/images/banners/${game}-title.webp`
    : game === 'blackjack' || game === 'hilo' || game === 'wheel'
      ? undefined
      : seasonalPreview
        ? `/images/${theme}.webp`
        : `/images/banners/${banners[game]}.webp`;

  return (
    <div
      className={`game-art art-${game}${titled ? ' titled-art' : ''}`}
      data-card-table={cardGame ? game : undefined}
      aria-hidden="true"
    >
      {banner && (
        <picture>
          {titled && featured && (
            <source
              media="(max-width: 560px)"
              srcSet={`/images/banners/${game}-title-mobile.webp`}
            />
          )}
          <img
            className="banner-image"
            src={banner}
            alt=""
            loading={featured ? 'eager' : 'lazy'}
            fetchPriority={featured ? 'high' : undefined}
          />
        </picture>
      )}
      {game === 'wheel' && <WheelArt branded={branded} eager={featured} />}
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
        <div className="card-banner-hand">
          <span>{game === 'blackjack' ? 'A♠' : '7♣'}</span>
          <span>{game === 'blackjack' ? 'K♥' : 'Q♦'}</span>
        </div>
      )}
    </div>
  );
}
