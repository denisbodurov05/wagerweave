import { Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ActionFeedback } from '../../components/ActionFeedback';
import { Modal } from '../../components/Modal';
import { SelectField } from '../../components/SelectField';
import { read, write } from '../../lib/api';
import { gameName, parseDollars } from '../../lib/format';
import { useAction } from '../../lib/useAction';
import { useResource } from '../../lib/useResource';

type GameRelease = { key: string; title: string; skins: string[] };
const readReleases = read<GameRelease[]>;

type Props = { operator: string; operatorName: string; initialGame?: string; refresh: () => void };

export function PublishOffer({ operator, operatorName, initialGame, refresh }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className="button primary"
        onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true });
          setOpen(true);
        }}
      >
        <Plus size={17} aria-hidden="true" /> Publish offer
      </button>
      {open && (
        <OfferDialog
          operator={operator}
          operatorName={operatorName}
          initialGame={initialGame}
          refresh={refresh}
          onDismiss={() => setOpen(false)}
        />
      )}
    </>
  );
}

function OfferDialog({
  operator,
  operatorName,
  initialGame,
  refresh,
  onDismiss,
}: Props & { onDismiss: () => void }) {
  const releases = useResource('/games', readReleases);
  const [game, setGame] = useState(initialGame || 'tumble');
  const [pickedSkin, setPickedSkin] = useState<string>();
  const action = useAction();
  const ordered = releases.data ?? [];
  const selected = ordered.find((item) => item.key === game);
  const skin = selected?.skins.find((item) => item === pickedSkin) ?? selected?.skins[0] ?? null;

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
    <Modal
      wide
      title={action.message ? 'Offer published' : 'Publish offer'}
      description={
        action.message ? undefined : (
          <>
            Publish an offer for <strong>{operatorName}</strong>. Reusing an offer key creates a new
            revision.
          </>
        )
      }
      onDismiss={onDismiss}
      dismissible={!action.working}
    >
      {action.message ? (
        <div className="modal-form">
          <ActionFeedback error="" message={action.message} />
          <div className="modal-actions">
            <button autoFocus type="button" className="button primary" onClick={onDismiss}>
              Done
            </button>
          </div>
        </div>
      ) : (
        <form className="modal-form" onSubmit={publish}>
          <div className="staff-fields">
            <SelectField
              label="Game"
              value={selected?.key ?? null}
              options={ordered.map((item) => ({ value: item.key, label: gameName(item.key) }))}
              placeholder={releases.loading ? 'Loading games…' : 'Choose a game'}
              onValueChange={(value) => {
                setGame(value);
                setPickedSkin(undefined);
              }}
              disabled={action.working || !ordered.length}
            />
            <SelectField
              label="Skin"
              name="skin"
              value={skin}
              options={(selected?.skins ?? []).map((item) => ({ value: item, label: item }))}
              onValueChange={setPickedSkin}
              placeholder="No skins available"
              disabled={action.working || !skin}
              required
            />
            <label>
              Offer key
              <input
                data-modal-focus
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
          <div className="modal-actions">
            <button
              type="button"
              className="button secondary"
              onClick={onDismiss}
              disabled={action.working}
            >
              Cancel
            </button>
            <button type="submit" className="button primary" disabled={action.working || !skin}>
              {action.working ? 'Publishing…' : 'Publish offer'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
