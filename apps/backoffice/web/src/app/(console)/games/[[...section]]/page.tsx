import { notFound } from 'next/navigation';
import { GamesPage } from '../../../../features/games/GamesPage';
import { allGames, gameSections, type GameSection } from '../../../../lib/games';

export const metadata = { title: 'Games' };

export default async function Page({ params }: { params: Promise<{ section?: string[] }> }) {
  const { section = [] } = await params;
  const [value] = section;
  if (!value) return <GamesPage />;
  if (section.length !== 1) notFound();
  if (Object.hasOwn(gameSections, value)) return <GamesPage section={value as GameSection} />;
  if (allGames.some((game) => game.id === value)) return <GamesPage initialGame={value} />;
  notFound();
}
