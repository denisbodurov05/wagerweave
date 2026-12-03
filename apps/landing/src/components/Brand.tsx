import Link from 'next/link';

export function Brand() {
  return (
    <Link className="brand" href="/" aria-label="Wagerweave home">
      <img
        className="brand-mark"
        src="/brand/wagerweave-round.png"
        width="192"
        height="194"
        alt=""
      />
      <span className="brand-wordmark" aria-hidden="true" />
    </Link>
  );
}
