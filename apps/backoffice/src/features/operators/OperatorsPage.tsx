'use client';

import { Failure, Loading } from '../../components/Feedback';
import { PageHeading } from '../../components/Records';
import { readOperators } from '../../lib/api';
import { useResource } from '../../lib/useResource';
import { OperatorTable } from './OperatorTable';

export function OperatorsPage() {
  const operators = useResource('/operators', readOperators);
  return (
    <>
      <PageHeading title="Operators" />
      {operators.loading && <Loading />}
      {operators.error && <Failure message={operators.error} retry={operators.retry} />}
      {operators.data && <OperatorTable operators={operators.data} />}
    </>
  );
}
