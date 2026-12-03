import { RoundsPage } from '../../../features/rounds/RoundsPage';

export const metadata = { title: 'Rounds' };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ operator?: string | string[] }>;
}) {
  const { operator } = await searchParams;
  return <RoundsPage initialOperator={typeof operator === 'string' ? operator : undefined} />;
}
