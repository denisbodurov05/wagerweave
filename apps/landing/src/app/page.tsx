import { ContactSection } from '../components/ContactSection';
import { FeaturedGames } from '../components/FeaturedGames';
import { GameCollection } from '../components/GameCollection';

export default function HomePage() {
  return (
    <>
      <FeaturedGames />
      <GameCollection />
      <ContactSection studio />
    </>
  );
}
