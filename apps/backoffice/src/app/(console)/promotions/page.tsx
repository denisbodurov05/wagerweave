import { PromotionsPage } from '../../../features/promotions/PromotionsPage';
import { queryValue, type PageQuery } from '../../../lib/query';

export const metadata = { title: 'Promotions' };

export default async function Page({ searchParams }: { searchParams: Promise<PageQuery> }) {
  const query = await searchParams;
  return (
    <PromotionsPage
      key={JSON.stringify(query)}
      operator={queryValue(query, 'operator')}
      game={queryValue(query, 'game')}
      playerReference={queryValue(query, 'playerReference')}
    />
  );
}
