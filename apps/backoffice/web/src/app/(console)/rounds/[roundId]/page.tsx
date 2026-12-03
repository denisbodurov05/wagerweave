import { RoundDetailPage } from '../../../../features/rounds/RoundDetailPage';

export const metadata = { title: 'Round details' };

export default async function Page({ params }: { params: Promise<{ roundId: string }> }) {
  return <RoundDetailPage id={(await params).roundId} />;
}
