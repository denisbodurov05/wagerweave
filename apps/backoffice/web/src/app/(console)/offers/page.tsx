import { OffersPage } from '../../../features/offers/OffersPage';
import { queryValue, type PageQuery } from '../../../lib/query';

export const metadata = { title: 'Offers' };

export default async function Page({ searchParams }: { searchParams: Promise<PageQuery> }) {
  const query = await searchParams;
  return (
    <OffersPage
      key={JSON.stringify(query)}
      initialOperator={queryValue(query, 'operator')}
      initialGame={queryValue(query, 'game')}
    />
  );
}
