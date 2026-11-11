import { useEffect, useState } from 'react';
import { timestampDate } from '@bufbuild/protobuf/wkt';
import { RoundStatus, type RoundSummary } from '@wagerweave/contracts/rgs';
import { Variant, type SpireRisk } from '@wagerweave/contracts/mines';
import type { SandboxAccount } from '../../../sandbox';
import { readRevealDemoHistory } from '../../hooks/useRevealRound';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const statusLabels = {
  [RoundStatus.UNSPECIFIED]: 'Unknown',
  [RoundStatus.PENDING]: 'Pending',
  [RoundStatus.SETTLED]: 'Settled',
  [RoundStatus.REJECTED]: 'Rejected',
  [RoundStatus.VOIDED]: 'Voided',
};

export function RoundHistory({
  sandbox,
  variant,
  describeRound,
}: {
  sandbox: SandboxAccount | null;
  variant: Variant;
  describeRound: (count: number, risk?: SpireRisk) => string;
}) {
  const [rounds, setRounds] = useState<RoundSummary[]>([]);
  const [cursor, setCursor] = useState('');
  const [next, setNext] = useState('');
  const [loading, setLoading] = useState(!!sandbox);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!sandbox) return;
    const abort = new AbortController();
    void sandbox
      .history(cursor, abort.signal)
      .then((page) => {
        if (abort.signal.aborted) return;
        setRounds((previous) => [...previous, ...page.rounds]);
        setNext(page.nextBeforeRoundId);
      })
      .catch(() => {
        if (!abort.signal.aborted) setError(true);
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, [sandbox, cursor]);

  const history = sandbox
    ? rounds.map((round) => ({
        ...round,
        date: round.createdAt ? timestampDate(round.createdAt) : undefined,
        label: statusLabels[round.status],
        showPayout: round.status === RoundStatus.SETTLED,
      }))
    : readRevealDemoHistory(variant).map((round) => ({
        ...round,
        date: new Date(round.date),
        currency: 'USD',
        label: round.hit ? 'Mine hit' : 'Cashed out',
        showPayout: true,
      }));

  return (
    <>
      {history.length > 0 && (
        <ul className="mines-history" aria-label="Played rounds">
          {history.map(
            ({
              id,
              date,
              label,
              mineCount,
              spireRisk,
              wagerMinor,
              payoutMinor,
              currency,
              showPayout,
            }) => {
              const money = new Intl.NumberFormat(undefined, {
                style: 'currency',
                currency: currency || 'USD',
              });
              return (
                <li className="mines-dialog-card" key={id}>
                  <div>
                    {date && <time dateTime={date.toISOString()}>{dateFormat.format(date)}</time>}
                    <strong>{label}</strong>
                  </div>
                  {mineCount !== undefined && <small>{describeRound(mineCount, spireRisk)}</small>}
                  <div>
                    <span>Bet {money.format(Number(wagerMinor) / 100)}</span>
                    {showPayout && <span>Payout {money.format(Number(payoutMinor) / 100)}</span>}
                  </div>
                </li>
              );
            },
          )}
        </ul>
      )}
      {loading && <p role="status">Loading rounds…</p>}
      {error && <p role="alert">Could not load round history. Open it again to retry.</p>}
      {!loading && !error && history.length === 0 && <p>No rounds yet.</p>}
      {!error && next && next !== cursor && (
        <button
          type="button"
          className="mines-primary"
          disabled={loading}
          onClick={() => {
            setLoading(true);
            setCursor(next);
          }}
        >
          Load more
        </button>
      )}
    </>
  );
}
