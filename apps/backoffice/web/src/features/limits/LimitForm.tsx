import type { FormEvent } from 'react';
import { ActionFeedback } from '../../components/ActionFeedback';
import { GameFilter } from '../../components/GameFilter';
import { parseDollars } from '../../lib/format';
import { useAction } from '../../lib/useAction';
import { saveLimit, type LimitRule } from './api';

export function LimitForm({
  operator,
  game,
  player,
  rule,
  refresh,
  reset,
}: {
  operator: string;
  game: string;
  player: string;
  rule?: LimitRule;
  refresh: () => void;
  reset: () => void;
}) {
  const action = useAction();

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void action.run(async () => {
      const cap = String(data.get('cap')).trim();
      await saveLimit(operator, {
        game: rule ? rule.game : String(data.get('game')),
        playerReference: rule ? rule.playerReference : String(data.get('playerReference')).trim(),
        maxWagerMinor: cap ? parseDollars(cap) : null,
        blocked: data.has('blocked'),
        enabled: data.has('enabled'),
        reason: String(data.get('reason')).trim(),
      });
      refresh();
      return 'Limit saved.';
    });
  }

  return (
    <form className="staff-form" onSubmit={save} id="limit-form">
      <h2>{rule ? 'Edit limit' : 'Set a limit'}</h2>
      <p className="form-note">
        Stake caps apply to the total per round. Blocked players can resume a pending round.
      </p>
      <div className="staff-fields">
        <GameFilter
          label="Game scope"
          name="game"
          defaultValue={rule ? (rule.game ?? '') : game}
          disabled={!!rule}
        />
        <label>
          Player reference
          <input
            name="playerReference"
            defaultValue={rule?.playerReference ?? player}
            placeholder="All players if blank"
            maxLength={128}
            readOnly={!!rule}
          />
        </label>
        <label>
          Maximum wager in USD
          <input
            name="cap"
            type="number"
            min="0.01"
            max="1000000"
            step="0.01"
            defaultValue={rule?.maxWagerMinor ? (rule.maxWagerMinor / 100).toFixed(2) : ''}
            placeholder="Optional"
          />
        </label>
        <label>
          Reason
          <input name="reason" maxLength={256} defaultValue={rule?.reason ?? ''} required />
        </label>
      </div>
      <div className="check-fields">
        <label>
          <input name="blocked" type="checkbox" defaultChecked={rule?.blocked} />
          Block play
        </label>
        <label>
          <input name="enabled" type="checkbox" defaultChecked={rule?.enabled ?? true} />
          Enabled
        </label>
      </div>
      <ActionFeedback error={action.error} message={action.message} />
      <div className="row-actions">
        <button type="submit" className="button primary" disabled={action.working}>
          {action.working ? 'Saving…' : 'Save limit'}
        </button>
        {rule && (
          <button type="button" className="button secondary" onClick={reset}>
            New scope
          </button>
        )}
      </div>
    </form>
  );
}
