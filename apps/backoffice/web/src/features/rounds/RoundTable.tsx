import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import type { RoundSummary } from '@wagerweave/contracts/rgs';
import { Empty } from '../../components/Feedback';
import { Status } from '../../components/Status';
import { Table } from '../../components/table/Table';
import { gameName, money, roundStatus, time } from '../../lib/format';

export function RoundTable({ rounds }: { rounds: RoundSummary[] }) {
  if (!rounds.length) return <Empty>No rounds match these filters.</Empty>;
  return (
    <Table headings={['Round', 'Game', 'Status', 'Wager', 'Payout', 'Started']}>
      {rounds.map((round) => (
        <tr key={round.id}>
          <td>
            <Link
              className="record-link"
              href={`/rounds/${round.id}`}
              aria-label={`Open round ${round.id}`}
            >
              <code>{round.id.slice(0, 8)}</code>
              <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
            <small>
              {round.offerKey} · r{round.offerRevision}
            </small>
          </td>
          <td>{gameName(round.game)}</td>
          <td>
            <Status value={roundStatus(round.status)} />
          </td>
          <td className="numeric">{money(round.wagerMinor, round.currency)}</td>
          <td className="numeric">{money(round.payoutMinor, round.currency)}</td>
          <td>{time(round.createdAt)}</td>
        </tr>
      ))}
    </Table>
  );
}
