import { LimitsPage } from '../../../features/limits/LimitsPage';
import { queryValue, type PageQuery } from '../../../lib/query';

export const metadata = { title: 'Limits' };

export default async function Page({ searchParams }: { searchParams: Promise<PageQuery> }) {
  const query = await searchParams;
  return (
    <LimitsPage
      key={JSON.stringify(query)}
      operator={queryValue(query, 'operator')}
      game={queryValue(query, 'game')}
      playerReference={queryValue(query, 'playerReference')}
    />
  );
}
