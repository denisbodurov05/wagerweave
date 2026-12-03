import Link from 'next/link';

export function Brand() {
  return (
    <Link className="brand" href="/" aria-label="Wagerweave overview">
      <img src="/brand/wagerweave-round.png" width="32" height="32" alt="" />
      <span className="wordmark" aria-hidden="true" />
    </Link>
  );
}
