import { Hand, Plus } from 'lucide-react';
import { Action } from '@wagerweave/contracts/cards';

export function BlackjackActions({
  busy,
  move,
}: {
  busy: boolean;
  move: (action: Action) => void;
}) {
  return (
    <div className="card-action-row">
      <button
        className="card-action card-action-main"
        type="button"
        disabled={busy}
        onClick={() => move(Action.HIT)}
      >
        <Plus size={19} aria-hidden="true" /> Hit
      </button>
      <button
        className="card-action"
        type="button"
        disabled={busy}
        onClick={() => move(Action.STAND)}
      >
        <Hand size={17} aria-hidden="true" /> Stand
      </button>
    </div>
  );
}
