import type { Metadata } from 'next';
import { TumblePreview } from './tumble-preview';

export const metadata: Metadata = {
  title: 'Tumble',
  description: 'Play the Wagerweave Tumble slot in four seasonal themes with virtual credits.',
};

export default function TumblePage() {
  const gameUrl = process.env.NEXT_PUBLIC_DEMO_GAME_URL ?? 'http://127.0.0.1:5174/';
  return (
    <>
      <h1>Tumble</h1>
      <p>Choose a season to play Tumble with virtual credits.</p>
      <TumblePreview gameUrl={gameUrl} />
    </>
  );
}
