import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { Empty } from '../../components/Feedback';
import { Table } from '../../components/Records';
import type { Operator } from '../../lib/api';

export function OperatorTable({ operators }: { operators: Operator[] }) {
  if (!operators.length) return <Empty>No operators have been provisioned.</Empty>;
  return (
    <Table headings={['Operator', 'Wallet', 'Enabled offers']}>
      {operators.map((operator) => (
        <tr key={operator.id}>
          <td>
            <Link className="record-link" href={`/operators/${operator.id}`}>
              {operator.key}
              <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </td>
          <td>{operator.seamlessWallet ? 'Seamless' : 'RGS sandbox'}</td>
          <td className="numeric">{operator.enabledOffers}</td>
        </tr>
      ))}
    </Table>
  );
}
