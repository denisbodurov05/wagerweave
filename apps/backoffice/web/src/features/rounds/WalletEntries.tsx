import type { WalletEntry } from '@wagerweave/contracts/rgs';
import { Empty } from '../../components/Feedback';
import { Status } from '../../components/Status';
import { Table } from '../../components/table/Table';
import { money, time } from '../../lib/format';

export function WalletEntries({ entries, currency }: { entries: WalletEntry[]; currency: string }) {
  return (
    <section className="record-section" aria-labelledby="wallet-heading">
      <h2 id="wallet-heading">Wallet transactions</h2>
      {entries.length ? (
        <Table headings={['Type', 'Amount', 'Balance after', 'Reference', 'Recorded']}>
          {entries.map((entry) => (
            <tr key={entry.reference}>
              <td>
                <Status value={entry.kind} />
              </td>
              <td className="numeric">{money(entry.amountMinor, currency)}</td>
              <td className="numeric">{money(entry.balanceAfterMinor, currency)}</td>
              <td>
                <code>{entry.reference}</code>
              </td>
              <td>{time(entry.createdAt)}</td>
            </tr>
          ))}
        </Table>
      ) : (
        <Empty>No wallet transactions are recorded for this round.</Empty>
      )}
    </section>
  );
}
