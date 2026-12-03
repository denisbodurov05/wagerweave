import { useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ActionFeedback } from '../../components/ActionFeedback';
import { write, type Operator } from '../../lib/api';
import { useAction } from '../../lib/useAction';

export function ProvisionOperator({ refresh }: { refresh: () => void }) {
  const action = useAction();
  const pending = useRef<{ key: string; credential: string } | undefined>(undefined);
  const [issued, setIssued] = useState<{ operator: Operator; credential: string }>();

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const key = String(new FormData(form).get('key')).trim();
    void action.run(async () => {
      if (pending.current?.key !== key) {
        const bytes = crypto.getRandomValues(new Uint8Array(32));
        const credential = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
        pending.current = { key, credential };
      }
      const request = pending.current;
      const operator = await write<Operator>('/operators', request);
      setIssued({ operator, credential: request.credential });
      pending.current = undefined;
      form.reset();
      refresh();
      return 'Sandbox operator created.';
    });
  }

  return (
    <details className="disclosure">
      <summary>Add sandbox operator</summary>
      <form className="staff-form" onSubmit={create}>
        <label>
          Operator key
          <input
            name="key"
            maxLength={63}
            pattern="[a-z0-9][a-z0-9\-]{0,62}"
            placeholder="partner-sandbox"
            disabled={!!issued || action.working}
            required
          />
        </label>
        <ActionFeedback error={action.error} message={action.message} />
        {issued ? (
          <>
            <p className="form-note">Save this API key before leaving the page.</p>
            <code className="credential-value" aria-label="Operator API key">
              {issued.credential}
            </code>
            <div className="row-actions">
              <button
                type="button"
                className="button secondary"
                onClick={() =>
                  void action.run(async () => {
                    await navigator.clipboard.writeText(issued.credential);
                    return 'API key copied.';
                  })
                }
              >
                Copy API key
              </button>
              <Link className="button primary" href={`/operators/${issued.operator.id}`}>
                Open operator
              </Link>
              <button
                type="button"
                className="button secondary"
                onClick={() => setIssued(undefined)}
              >
                Done
              </button>
            </div>
          </>
        ) : (
          <button type="submit" className="button primary" disabled={action.working}>
            {action.working ? 'Creating…' : 'Create operator'}
          </button>
        )}
      </form>
    </details>
  );
}
