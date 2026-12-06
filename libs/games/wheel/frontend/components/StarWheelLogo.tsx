import asset from '../assets/star-wheel-logo.svg';

const logo = asset as string | { src: string };
const source = typeof logo === 'string' ? logo : logo.src;

export function StarWheelLogo({
  decorative = false,
  eager = false,
}: {
  decorative?: boolean;
  eager?: boolean;
}) {
  return (
    <img
      className="star-wheel-logo"
      src={source}
      width={1928}
      height={541}
      alt={decorative ? '' : 'Star Wheel'}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      style={{ display: 'block', width: '100%', height: 'auto' }}
    />
  );
}
