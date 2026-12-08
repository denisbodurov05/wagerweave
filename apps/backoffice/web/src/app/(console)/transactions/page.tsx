import { TransactionsPage } from '../../../features/transactions/TransactionsPage';
import { queryValue, type PageQuery } from '../../../lib/query';

export const metadata = { title: 'Transactions' };

export default async function Page({ searchParams }: { searchParams: Promise<PageQuery> }) {
  const query = await searchParams;
  return (
    <TransactionsPage
      key={JSON.stringify(query)}
      operator={queryValue(query, 'operator')}
      playerReference={queryValue(query, 'playerReference')}
      roundId={queryValue(query, 'roundId')}
    />
  );
}
