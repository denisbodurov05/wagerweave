import Link from 'next/link';

export function Brand() {
  return (
    <Link className="brand" href="/" aria-label="Wagerweave overview">
      <img src="/brand/wagerweave-emblem-with-label-light.svg" width="1010" height="176" alt="" />
    </Link>
  );
}
