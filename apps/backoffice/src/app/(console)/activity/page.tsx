import { ActivityPage } from '../../../features/activity/ActivityPage';
import { queryValue, type PageQuery } from '../../../lib/query';

export const metadata = { title: 'Audit log' };

export default async function Page({ searchParams }: { searchParams: Promise<PageQuery> }) {
  const operator = queryValue(await searchParams, 'operator');
  return <ActivityPage key={operator} operator={operator} />;
}
