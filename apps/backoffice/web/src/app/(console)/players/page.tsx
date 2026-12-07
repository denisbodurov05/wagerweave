import { PlayersPage } from '../../../features/players/PlayersPage';
import { queryValue, type PageQuery } from '../../../lib/query';

export const metadata = { title: 'Players' };

export default async function Page({ searchParams }: { searchParams: Promise<PageQuery> }) {
  const query = await searchParams;
  return <PlayersPage key={JSON.stringify(query)} operator={queryValue(query, 'operator')} />;
}
