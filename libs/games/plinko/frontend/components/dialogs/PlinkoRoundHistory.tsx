import { useEffect, useState } from 'react';
import { timestampDate } from '@bufbuild/protobuf/wkt';
import { Risk } from '@wagerweave/contracts/plinko';
import { RoundStatus, type RoundSummary } from '@wagerweave/contracts/rgs';
import { dollars, type SandboxAccount } from '@wagerweave/frontend-runtime/sandbox';
import type { DemoRound } from '../../model/rounds';

const riskNames = {
  [Risk.UNSPECIFIED]: '',
  [Risk.LOW]: 'Low',
  [Risk.MEDIUM]: 'Medium',
  [Risk.HIGH]: 'High',
};

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'medium' });
const statusLabels = {
  [RoundStatus.UNSPECIFIED]: 'Unknown',
  [RoundStatus.PENDING]: 'Pending',
  [RoundStatus.SETTLED]: 'Settled',
  [RoundStatus.REJECTED]: 'Rejected',
  [RoundStatus.VOIDED]: 'Voided',
};

export function PlinkoRoundHistory({
  sandbox,
  demoHistory,
}: {
  sandbox: SandboxAccount | null;
  demoHistory: DemoRound[];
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
        status: statusLabels[round.status],
        options: round.plinkoOptions,
      }))
    : demoHistory.map((round) => ({ ...round, currency: 'USD', status: 'Settled' }));

  return (
    <>
      {history.length > 0 && (
        <ul className="plinko-history" aria-label="Played rounds">
          {history.map(({ id, date, currency, status, wagerMinor, payoutMinor, options }) => {
            const money = new Intl.NumberFormat(undefined, {
              style: 'currency',
              currency: currency || 'USD',
            });
            return (
              <li key={id} className="plinko-dialog-card">
                <div className="plinko-history-meta">
                  {date && <time dateTime={date.toISOString()}>{dateFormat.format(date)}</time>}
                  <span>{status}</span>
                </div>
                {options && (
                  <small className="plinko-history-meta">
                    {options.rows} lines · {riskNames[options.risk]} · {options.balls}{' '}
                    {options.balls === 1 ? 'ball' : 'balls'}
                  </small>
                )}
                <div className="plinko-history-amounts">
                  <span>Bet {money.format(dollars(wagerMinor))}</span>
                  {status === 'Settled' && <span>Payout {money.format(dollars(payoutMinor))}</span>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {loading && <p role="status">Loading rounds…</p>}
      {error && <p role="alert">Could not load round history. Open it again to retry.</p>}
      {!loading && !error && history.length === 0 && <p>No rounds yet.</p>}
      {next && next !== cursor && (
        <button
          type="button"
          disabled={loading}
          onClick={() => {
            setError(false);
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
