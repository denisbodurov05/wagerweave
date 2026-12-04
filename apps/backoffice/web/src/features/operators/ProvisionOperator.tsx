import { useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Copy, KeyRound, Plus } from 'lucide-react';
import { ActionFeedback } from '../../components/ActionFeedback';
import { Modal } from '../../components/Modal';
import { write, type Operator } from '../../lib/api';
import { useAction } from '../../lib/useAction';

export function ProvisionOperator({ refresh }: { refresh: () => void }) {
  const action = useAction();
  const pending = useRef<{ key: string; credential: string } | undefined>(undefined);
  const [issued, setIssued] = useState<{ operator: Operator; credential: string }>();
  const [open, setOpen] = useState(false);
  const [slug, setSlug] = useState('');
  const [copyStatus, setCopyStatus] = useState('');
  const apiKey = useRef<HTMLInputElement>(null);

  function dismiss() {
    setIssued(undefined);
    setCopyStatus('');
    action.reset();
    setOpen(false);
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const key = String(new FormData(event.currentTarget).get('key')).trim();
    void action.run(async () => {
      if (pending.current?.key !== key) {
        const bytes = crypto.getRandomValues(new Uint8Array(32));
        const credential = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
        pending.current = { key, credential };
      }
      const request = pending.current;
      const operator = await write<Operator>('/operators', request);
      setIssued({ operator, credential: request.credential });
      setSlug('');
      pending.current = undefined;
      refresh();
      return '';
    });
  }

  return (
    <>
      <button type="button" className="button primary" onClick={() => setOpen(true)}>
        <Plus size={17} aria-hidden="true" />
        Add operator
      </button>
      {open && (
        <Modal
          title={issued ? `API key for ${issued.operator.key}` : 'New sandbox operator'}
          description={
            issued
              ? 'Save this key before closing. Send it as a bearer token in the Authorization header of operator API requests.'
              : 'Creates a sandbox operator with an RGS wallet and a separate API key.'
          }
          dismissible={!action.working}
          onDismiss={dismiss}
        >
          {issued ? (
            <div className="modal-form">
              <label>
                Operator API key
                <input
                  ref={apiKey}
                  className="credential-value"
                  readOnly
                  value={issued.credential}
                  spellCheck={false}
                />
              </label>
              {copyStatus && (
                <p className="action-feedback" role="status">
                  {copyStatus}
                </p>
              )}
              <div className="modal-actions">
                <button
                  type="button"
                  className="button secondary"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(issued.credential);
                      setCopyStatus('API key copied.');
                    } catch {
                      apiKey.current?.focus();
                      apiKey.current?.select();
                      setCopyStatus('API key selected for copying.');
                    }
                  }}
                >
                  <Copy size={16} aria-hidden="true" />
                  Copy API key
                </button>
                <Link
                  className="button secondary"
                  href={`/operators/${issued.operator.id}`}
                  onClick={dismiss}
                >
                  Open operator <ArrowUpRight size={16} aria-hidden="true" />
                </Link>
                <button type="button" className="button primary" onClick={dismiss}>
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form className="modal-form" onSubmit={create}>
              <label>
                Operator slug
                <input
                  data-modal-focus
                  name="key"
                  maxLength={63}
                  pattern="[a-z0-9][a-z0-9\-]{0,62}"
                  placeholder="partner-sandbox"
                  autoComplete="off"
                  spellCheck={false}
                  value={slug}
                  onChange={(event) => setSlug(event.currentTarget.value)}
                  disabled={action.working}
                  aria-describedby="operator-slug-help"
                  required
                />
              </label>
              <p className="form-note" id="operator-slug-help">
                Use lowercase letters, digits, and hyphens.
              </p>
              <p className="form-note credential-note">
                <KeyRound size={17} aria-hidden="true" />
                The generated API key is shown once when creation succeeds.
              </p>
              <ActionFeedback error={action.error} message={action.message} />
              <div className="modal-actions">
                <button
                  type="button"
                  className="button secondary"
                  onClick={dismiss}
                  disabled={action.working}
                >
                  Cancel
                </button>
                <button type="submit" className="button primary" disabled={action.working}>
                  {action.working ? 'Creating…' : 'Create operator'}
                </button>
              </div>
            </form>
          )}
        </Modal>
      )}
    </>
  );
}
