import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { Empty } from '../../components/Feedback';
import { Table } from '../../components/table/Table';
import { RowAction } from '../../components/RowAction';
import type { Operator } from '../../lib/api';

export function OperatorTable({ operators }: { operators: Operator[] }) {
  if (!operators.length) return <Empty>No operators have been provisioned.</Empty>;
  return (
    <Table headings={['Operator', 'Wallet', 'Enabled offers', 'Actions']}>
      {operators.map((operator) => (
        <tr key={operator.id}>
          <td>
            <Link className="record-link" href={`/operators/${operator.id}`}>
              {operator.key}
            </Link>
          </td>
          <td>{operator.seamlessWallet ? 'Seamless' : 'RGS sandbox'}</td>
          <td className="numeric">{operator.enabledOffers}</td>
          <td>
            <RowAction
              label="Open operator"
              context={operator.key}
              icon={ArrowUpRight}
              href={`/operators/${operator.id}`}
            />
          </td>
        </tr>
      ))}
    </Table>
  );
}
