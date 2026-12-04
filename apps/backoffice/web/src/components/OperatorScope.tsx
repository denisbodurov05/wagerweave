'use client';

import { useState, type ReactNode } from 'react';
import { readOperators, type Operator } from '../lib/api';
import { useResource } from '../lib/useResource';
import { Empty, Failure, Loading } from './Feedback';
import { OperatorPicker } from './OperatorPicker';

export function OperatorScope({
  initialOperator,
  filters,
  actions,
  children,
}: {
  initialOperator?: string;
  filters?: ReactNode;
  actions?: (operator: Operator) => ReactNode;
  children: (operator: Operator) => ReactNode;
}) {
  const directory = useResource('/operators', readOperators);
  const [id, setId] = useState(initialOperator);
  if (directory.loading) return <Loading />;
  if (directory.error) return <Failure message={directory.error} retry={directory.retry} />;
  const operators = directory.data ?? [];
  const selected = id ? operators.find((operator) => operator.id === id) : operators[0];
  if (!operators.length) return <Empty>No operators are available.</Empty>;
  return (
    <>
      <div className="scope-toolbar-row">
        <div className="scope-toolbar" role="group" aria-label="Filters">
          <OperatorPicker operators={operators} selected={selected?.id ?? ''} onChange={setId} />
          {filters}
        </div>
        {selected && actions?.(selected)}
      </div>
      {selected ? children(selected) : <Empty>Choose an operator.</Empty>}
    </>
  );
}
