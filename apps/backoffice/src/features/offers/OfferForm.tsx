import { useState, type FormEvent } from 'react';
import { ActionFeedback } from '../../components/ActionFeedback';
import { read, write } from '../../lib/api';
import { gameName, parseDollars } from '../../lib/format';
import { useAction } from '../../lib/useAction';
import { useResource } from '../../lib/useResource';

type GameRelease = { key: string; title: string; skins: string[] };
const readReleases = read<GameRelease[]>;

export function OfferForm({
  operator,
  initialGame,
  refresh,
}: {
  operator: string;
  initialGame: string;
  refresh: () => void;
}) {
  const releases = useResource('/games', readReleases);
  const [game, setGame] = useState(initialGame || 'tumble');
  const action = useAction();
  const ordered = releases.data ?? [];
  const selected = ordered.find((item) => item.key === game);

  function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void action.run(async () => {
      const baseBetsMinor = String(data.get('stakes'))
        .trim()
        .split(/[\s,]+/)
        .map(parseDollars);
      const modes = ['GAME_MODE_NORMAL', ...data.getAll('mode').map(String)];
      const result = await write<{ key: string; revision: number }>(
        `/operators/${operator}/offers`,
        {
          game,
          key: String(data.get('key')).trim(),
          title: String(data.get('title')).trim(),
          skin: String(data.get('skin')),
          baseBetsMinor,
          modes,
        },
      );
      refresh();
      return `Published ${result.key} revision ${result.revision}.`;
    });
  }

  return (
    <details className="disclosure">
      <summary>Publish offer</summary>
      <form className="staff-form" onSubmit={publish}>
        <p className="form-note">
          An existing offer key gets a new revision. The engine validates the selected stakes.
        </p>
        <div className="staff-fields">
          <label>
            Game
            <select value={game} onChange={(event) => setGame(event.currentTarget.value)} required>
              {ordered.map((item) => (
                <option value={item.key} key={item.key}>
                  {gameName(item.key)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Skin
            <select key={game} name="skin" required>
              {selected?.skins.map((skin) => (
                <option value={skin} key={skin}>
                  {skin}
                </option>
              ))}
            </select>
          </label>
          <label>
            Offer key
            <input
              name="key"
              placeholder="blossom-bounty"
              pattern="[a-z0-9][a-z0-9\-]{0,62}"
              required
            />
          </label>
          <label>
            Title
            <input name="title" maxLength={100} required />
          </label>
          <label>
            Stakes in USD
            <input name="stakes" defaultValue="1.00, 2.00, 5.00" required maxLength={600} />
          </label>
        </div>
        {game === 'tumble' && (
          <div className="check-fields">
            <label>
              <input name="mode" type="checkbox" value="GAME_MODE_DOUBLE_CHANCE" />
              Double Chance
            </label>
            <label>
              <input name="mode" type="checkbox" value="GAME_MODE_FEATURE_BUY" />
              Feature Buy
            </label>
          </div>
        )}
        <ActionFeedback error={action.error || releases.error || ''} message={action.message} />
        <button type="submit" className="button primary" disabled={action.working || !selected}>
          {action.working ? 'Publishing…' : 'Publish offer'}
        </button>
      </form>
    </details>
  );
}
