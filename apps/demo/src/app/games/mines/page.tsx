import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Casino Mines',
  description: 'Play Casino Mines with virtual credits.',
};

export default function MinesPage() {
  const url = new URL(process.env.NEXT_PUBLIC_DEMO_GAME_URL ?? 'http://127.0.0.1:5174/');
  url.searchParams.set('game', 'mines');
  return (
    <>
      <h1>Casino Mines</h1>
      <p>Pick a mine count, reveal gems, and cash out when you’re ready.</p>
      <iframe
        src={url.href}
        title="Casino Mines demo"
        allow="autoplay; fullscreen"
        referrerPolicy="no-referrer"
      />
    </>
  );
}
