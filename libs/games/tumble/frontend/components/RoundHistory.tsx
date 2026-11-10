import { useEffect, useState } from 'react';
import { timestampDate } from '@bufbuild/protobuf/wkt';
import { GameMode } from '@wagerweave/contracts';
import { RoundStatus, type RoundSummary } from '@wagerweave/contracts/rgs';
import { decodeSpin } from '../api/client';
import { dollars } from '@wagerweave/frontend-runtime/sandbox';
import { useGame } from '../store/game';
import { Dialog } from './Dialog';

const labels = {
  [RoundStatus.UNSPECIFIED]: 'Unknown',
  [RoundStatus.PENDING]: 'Pending',
  [RoundStatus.SETTLED]: 'Settled',
  [RoundStatus.REJECTED]: 'Rejected',
  [RoundStatus.VOIDED]: 'Voided',
};
const modeLabels = {
  [GameMode.NORMAL]: 'Standard',
  [GameMode.DOUBLE_CHANCE]: 'Double Chance',
  [GameMode.FEATURE_BUY]: 'Feature Buy',
};

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'medium' });

export function RoundHistory({ close }: { close: () => void }) {
  const account = useGame((s) => s.sandbox);
  const demoHistory = useGame((s) => s.demoHistory);
  const [rows, setRows] = useState<RoundSummary[]>([]);
  const [cursor, setCursor] = useState('');
  const [next, setNext] = useState('');
  const [loading, setLoading] = useState(!!account);
  const [selectedRound, setSelectedRound] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!account) return;
    const abort = new AbortController();
    void account
      .history(cursor, abort.signal)
      .then((page) => {
        if (abort.signal.aborted) return;
        setRows((previous) => (cursor ? [...previous, ...page.rounds] : page.rounds));
        setNext(page.nextBeforeRoundId);
      })
      .catch(() => {
        if (!abort.signal.aborted)
          setError('Could not load round history. Open it again to retry.');
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, [account, cursor]);

  useEffect(() => {
    if (!account || !selectedRound) return;
    const abort = new AbortController();
    void account
      .getRound(selectedRound, abort.signal)
      .then(({ round }) => {
        if (abort.signal.aborted) return;
        if (!round?.playback || round.summary?.status !== RoundStatus.SETTLED)
          throw new Error('Round playback is missing');
        const result = decodeSpin(round.playback, dollars(round.summary.baseBetMinor));
        if (!useGame.getState().replayRound(result, round.summary.skin))
          throw new Error('The game is busy');
        close();
      })
      .catch(() => {
        if (!abort.signal.aborted) {
          setError('Could not load the replay. Try again.');
          setSelectedRound('');
        }
      });
    return () => abort.abort();
  }, [account, close, selectedRound]);

  const history = account
    ? rows.map((round) => ({
        id: round.id,
        title: modeLabels[round.mode],
        status: labels[round.status],
        date: round.createdAt ? timestampDate(round.createdAt) : null,
        wager: dollars(round.wagerMinor),
        win: dollars(round.payoutMinor),
        replay: round.status === RoundStatus.SETTLED ? () => setSelectedRound(round.id) : null,
      }))
    : demoHistory.map(({ result, mode, skin, createdAt }) => ({
        id: result.spinId,
        title: result.bonus.naturalTrigger ? 'Free Spins' : modeLabels[mode],
        status: labels[RoundStatus.SETTLED],
        date: new Date(createdAt),
        wager: result.betCharged,
        win: result.totalWin,
        replay: result.bonus.triggered
          ? () => {
              if (useGame.getState().replayRound(result, skin)) close();
              else setError('Could not start the replay. Try again.');
            }
          : null,
      }));

  return (
    <Dialog title="Round history" close={close} className="ww-round-history">
      {history.length > 0 && (
        <ul aria-label="Played rounds">
          {history.map(({ id, title, status, date, wager, win, replay }) => (
            <li key={id}>
              <div>
                <strong>
                  {title} · {status}
                </strong>
                {date && (
                  <small>
                    <time dateTime={date.toISOString()}>{dateFormat.format(date)}</time>
                  </small>
                )}
                <small>
                  Wager ${wager.toFixed(2)} · Win ${win.toFixed(2)}
                </small>
              </div>
              {replay && (
                <button
                  type="button"
                  className="ww-secondary"
                  disabled={!!selectedRound}
                  onClick={() => {
                    setError('');
                    replay();
                  }}
                >
                  {selectedRound === id ? 'Loading…' : 'Replay'}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {loading && <p role="status">Loading rounds…</p>}
      {error && <p role="alert">{error}</p>}
      {!loading && !error && history.length === 0 && <p>No rounds yet.</p>}
      {next && next !== cursor && (
        <button
          type="button"
          className="ww-secondary"
          disabled={loading || !!selectedRound}
          onClick={() => {
            setError('');
            setLoading(true);
            setCursor(next);
          }}
        >
          Load more
        </button>
      )}
    </Dialog>
  );
}
