import type { Metadata } from 'next';
import { ContactSection } from '../../components/ContactSection';
import { GameCollection } from '../../components/GameCollection';

export const metadata: Metadata = {
  title: 'Our games',
  description:
    'Discover seasonal Tumble slots, Plinko, Casino Mines and Moon Spire. Try every Wagerweave game with virtual credits.',
};

export default function GamesPage() {
  return (
    <>
      <GameCollection />
      <ContactSection />
    </>
  );
}
