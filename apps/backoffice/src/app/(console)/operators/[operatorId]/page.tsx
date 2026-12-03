import { OperatorDetailPage } from '../../../../features/operators/OperatorDetailPage';

export const metadata = { title: 'Operator' };

export default async function Page({ params }: { params: Promise<{ operatorId: string }> }) {
  return <OperatorDetailPage id={(await params).operatorId} />;
}
