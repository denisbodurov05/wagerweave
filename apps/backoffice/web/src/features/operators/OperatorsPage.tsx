'use client';

import { Failure, Loading } from '../../components/Feedback';
import { PageHeading } from '../../components/PageHeading';
import { readOperators } from '../../lib/api';
import { useResource } from '../../lib/useResource';
import { useCan } from '../staff/access';
import { OperatorTable } from './OperatorTable';
import { ProvisionOperator } from './ProvisionOperator';

export function OperatorsPage() {
  const operators = useResource('/operators', readOperators);
  const canManage = useCan('operators.manage');
  return (
    <>
      <PageHeading title="Operators">
        {canManage && <ProvisionOperator refresh={operators.retry} />}
      </PageHeading>
      {operators.loading && <Loading />}
      {operators.error && <Failure message={operators.error} retry={operators.retry} />}
      {operators.data && <OperatorTable operators={operators.data} />}
    </>
  );
}
