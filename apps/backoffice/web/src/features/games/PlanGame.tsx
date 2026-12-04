import { useState, type FormEvent } from 'react';
import { ActionFeedback } from '../../components/ActionFeedback';
import { Modal } from '../../components/Modal';
import { SelectField } from '../../components/SelectField';
import { gameTypes } from '../../lib/games';
import { useAction } from '../../lib/useAction';
import { savePlan, type PlannedGame } from './api';

export function PlanGame({
  onSaved,
  onDismiss,
}: {
  onSaved: (game: PlannedGame) => void;
  onDismiss: () => void;
}) {
  const action = useAction();
  const [title, setTitle] = useState('');
  const [key, setKey] = useState<string>();
  const suggested = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 63);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const family = gameTypes.find((type) => type === data.get('family'));
    if (!family) return;
    void action.run(async () => {
      onSaved(await savePlan({ key: key ?? suggested, title: title.trim(), family }));
      return '';
    });
  }

  return (
    <Modal
      title="Add planned game"
      description="Add a title to the internal catalogue while its engine and releases are in development."
      dismissible={!action.working}
      onDismiss={onDismiss}
    >
      <form className="modal-form" onSubmit={submit}>
        <label>
          Game title
          <input
            data-modal-focus
            value={title}
            onChange={(event) => setTitle(event.currentTarget.value)}
            maxLength={100}
            required
          />
        </label>
        <label>
          Game key
          <input
            value={key ?? suggested}
            onChange={(event) => setKey(event.currentTarget.value)}
            pattern="[a-z0-9][a-z0-9\-]{0,62}"
            maxLength={63}
            autoComplete="off"
            spellCheck={false}
            required
          />
        </label>
        <SelectField
          label="Category"
          name="family"
          defaultValue="Arcade"
          options={gameTypes.map((type) => ({ value: type, label: type }))}
          required
        />
        <ActionFeedback error={action.error} message={action.message} />
        <div className="modal-actions">
          <button
            type="button"
            className="button secondary"
            onClick={onDismiss}
            disabled={action.working}
          >
            Cancel
          </button>
          <button type="submit" className="button primary" disabled={action.working}>
            {action.working ? 'Saving…' : 'Add planned game'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
