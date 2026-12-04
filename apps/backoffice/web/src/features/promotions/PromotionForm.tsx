import { useRef, useState, type FormEvent } from 'react';
import { ActionFeedback } from '../../components/ActionFeedback';
import { GameFilter } from '../../components/GameFilter';
import { parseDollars, usd } from '../../lib/format';
import { useAction } from '../../lib/useAction';
import { grantPromotion } from './api';

export function PromotionForm({
  operator,
  initialGame,
  initialPlayer,
  refresh,
}: {
  operator: string;
  initialGame: string;
  initialPlayer: string;
  refresh: () => void;
}) {
  const action = useAction();
  const [game, setGame] = useState(initialGame);
  const attempt = useRef<{ id: string; data: string } | undefined>(undefined);

  function grant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    void action.run(async () => {
      const request = {
        game: String(data.get('game')),
        playerReference: String(data.get('playerReference')).trim(),
        label: String(data.get('label')).trim(),
        amountMinor: parseDollars(String(data.get('amount')).trim()),
      };
      const packed = JSON.stringify(request);
      if (attempt.current?.data !== packed)
        attempt.current = { id: crypto.randomUUID(), data: packed };
      await grantPromotion(operator, { id: attempt.current.id, ...request });
      attempt.current = undefined;
      form.reset();
      setGame(initialGame);
      refresh();
      return `Credited ${usd(request.amountMinor)} to ${request.playerReference}.`;
    });
  }

  return (
    <form className="staff-form" onSubmit={grant}>
      <h2>Grant sandbox credits</h2>
      <p className="form-note">
        The player can spend credits from their shared sandbox wallet. The game is recorded for
        reporting.
      </p>
      <div className="staff-fields">
        <label>
          Player reference
          <input name="playerReference" defaultValue={initialPlayer} maxLength={128} required />
        </label>
        <label>
          Promotion name
          <input name="label" maxLength={100} required />
        </label>
        <label>
          Credit amount in USD
          <input name="amount" type="number" step="0.01" min="0.01" max="100000" required />
        </label>
        <GameFilter name="game" value={game} onValueChange={setGame} />
      </div>
      <ActionFeedback error={action.error} message={action.message} />
      <button type="submit" className="button primary" disabled={action.working}>
        {action.working ? 'Crediting…' : 'Credit wallet'}
      </button>
    </form>
  );
}
