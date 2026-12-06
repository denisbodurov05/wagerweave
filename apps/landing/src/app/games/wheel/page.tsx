import type { Metadata } from 'next';
import { GameDetail } from '../../../components/GameDetail';
import { games } from '../../../data/games';

const game = games[6];
export const metadata: Metadata = {
  title: 'Star Wheel — Play the demo',
  description: game.description,
};
export default function GamePage() {
  return <GameDetail game={game} />;
}
