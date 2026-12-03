import { RoundsPage } from '../../../features/rounds/RoundsPage';
import { queryValue, type PageQuery } from '../../../lib/query';

export const metadata = { title: 'Rounds' };

export default async function Page({ searchParams }: { searchParams: Promise<PageQuery> }) {
  const query = await searchParams;
  return (
    <RoundsPage
      key={JSON.stringify(query)}
      initialOperator={queryValue(query, 'operator')}
      initialGame={queryValue(query, 'game')}
      initialPlayer={queryValue(query, 'playerReference')}
    />
  );
}
