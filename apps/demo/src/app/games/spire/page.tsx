import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Moon Spire',
  description: 'Climb the mysterious tower with virtual credits.',
};

export default function SpirePage() {
  const url = new URL(process.env.NEXT_PUBLIC_DEMO_GAME_URL ?? 'http://127.0.0.1:5174/');
  url.searchParams.set('game', 'spire');
  return (
    <>
      <h1>Moon Spire</h1>
      <p>Choose your path through eight floors and cash out before the tower claims your climb.</p>
      <iframe
        src={url.href}
        title="Moon Spire demo"
        allow="autoplay; fullscreen"
        referrerPolicy="no-referrer"
      />
    </>
  );
}
