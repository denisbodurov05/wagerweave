import Link from 'next/link';

export default function DemoLobby() {
  return (
    <>
      <h1>Play our games</h1>
      <p>Try Wagerweave games with virtual credits.</p>
      <article className="game-card">
        <p className="eyebrow">Slot</p>
        <h2>Tumble</h2>
        <p>Match symbols across cascades and explore four seasonal themes.</p>
        <Link className="button" href="/games/tumble">
          Explore Tumble
        </Link>
      </article>
      <article className="game-card">
        <p className="eyebrow">Arcade</p>
        <h2>Plinko</h2>
        <p>Follow the ball through a twelve-row board and see where it lands.</p>
        <Link className="button" href="/games/plinko">
          Play Plinko
        </Link>
      </article>
    </>
  );
}
