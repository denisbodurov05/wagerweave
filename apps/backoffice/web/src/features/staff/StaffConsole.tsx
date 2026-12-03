'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { ConsoleLayout } from '../../components/ConsoleLayout';
import { Failure, Loading } from '../../components/Feedback';
import { ApiError, read, sessionExpired, signOut, type Staff } from '../../lib/api';
import { StaffAccount } from '../../lib/staff';
import { Login } from './Login';

export function StaffConsole({ children }: { children: ReactNode }) {
  const [staff, setStaff] = useState<Staff | null>();
  const [error, setError] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const expire = () => setStaff(null);
    window.addEventListener(sessionExpired, expire);
    void read<Staff>('/session', controller.signal).then(
      (account) => {
        if (!controller.signal.aborted) setStaff(account);
      },
      (cause: unknown) => {
        if (controller.signal.aborted) return;
        if (cause instanceof ApiError && cause.status === 401) setStaff(null);
        else
          setError('Unable to reach the staff API. Start the RGS with backoffice access enabled.');
      },
    );
    return () => {
      controller.abort();
      window.removeEventListener(sessionExpired, expire);
    };
  }, [retry]);

  async function logout() {
    setSigningOut(true);
    setError('');
    try {
      await signOut();
      setStaff(null);
    } catch {
      setError('Sign-out could not be confirmed. Try again.');
    } finally {
      setSigningOut(false);
    }
  }

  if (staff)
    return (
      <ConsoleLayout
        username={staff.username}
        onSignOut={() => void logout()}
        signingOut={signingOut}
      >
        {error && <Failure message={error} />}
        <StaffAccount.Provider value={staff}>{children}</StaffAccount.Provider>
      </ConsoleLayout>
    );

  if (staff === null) return <Login onSignIn={setStaff} />;
  return (
    <main className="session-check">
      {error ? (
        <Failure
          message={error}
          retry={() => {
            setError('');
            setRetry((value) => value + 1);
          }}
        />
      ) : (
        <Loading>Checking staff session…</Loading>
      )}
    </main>
  );
}
