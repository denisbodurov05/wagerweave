'use client';

import { useState, type FormEvent } from 'react';
import { ArrowRight } from 'lucide-react';
import { Brand } from '../../components/Brand';
import { Failure } from '../../components/Feedback';
import { ApiError, signIn, type Staff } from '../../lib/api';

export function Login({ onSignIn }: { onSignIn: (staff: Staff) => void }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setError('');
    setBusy(true);
    try {
      onSignIn(await signIn(String(fields.get('username')), String(fields.get('password'))));
    } catch (cause) {
      setError(
        cause instanceof ApiError && cause.status === 401
          ? 'Sign-in failed. Check your staff credentials and that backoffice access is enabled.'
          : 'The staff API is unavailable. Try again.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="sign-in">
      <section className="sign-in-card" aria-labelledby="login-title">
        <Brand />
        <h1 id="login-title">Staff sign-in</h1>
        <p>Wagerweave Backoffice</p>
        <form onSubmit={submit}>
          <label>
            Username
            <input name="username" autoComplete="username" required />
          </label>
          <label>
            Password
            <input name="password" type="password" autoComplete="current-password" required />
          </label>
          {error && <Failure message={error} />}
          <button type="submit" className="button primary" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
            <ArrowRight size={17} aria-hidden="true" />
          </button>
        </form>
      </section>
      <div className="sign-in-art" aria-hidden="true">
        <img src="/brand/wagerweave-round.png" alt="" width="192" height="194" />
      </div>
    </main>
  );
}
