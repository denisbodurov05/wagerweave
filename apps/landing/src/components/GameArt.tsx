import type { GameId, ThemeKey } from '../data/games';

const banners = {
  tumble: 'blossom-bounty',
  plinko: 'plinko',
  mines: 'casino-mines',
  spire: 'moon-spire',
} satisfies Record<GameId, string>;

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
  const banner = seasonalPreview
    ? `/images/${theme}.webp`
    : `/images/banners/${banners[game]}.webp`;

  return (
    <div className={`game-art art-${game}`} aria-hidden="true">
      <img
        className="banner-image"
        src={banner}
        alt=""
        loading={eager ? 'eager' : 'lazy'}
        fetchPriority={eager ? 'high' : undefined}
      />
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
    </div>
  );
}
