import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Plinko',
  description: 'Play Wagerweave Plinko with virtual credits.',
};

export default function PlinkoPage() {
  const url = new URL(process.env.NEXT_PUBLIC_DEMO_GAME_URL ?? 'http://127.0.0.1:5174/');
  url.searchParams.set('game', 'plinko');
  return (
    <>
      <h1>Plinko</h1>
      <p>Choose your risk and line count, then drop up to ten balls.</p>
      <iframe
        src={url.href}
        title="Plinko demo"
        allow="autoplay; fullscreen"
        referrerPolicy="no-referrer"
      />
    </>
  );
}
