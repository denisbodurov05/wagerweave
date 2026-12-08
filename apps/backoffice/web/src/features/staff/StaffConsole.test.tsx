// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { ApiError, sessionExpired } from '../../lib/api';
import { useCan } from './access';
import { readSession, signIn, type Staff } from './api';
import { StaffConsole } from './StaffConsole';

vi.mock('next/navigation', () => ({ usePathname: () => '/players' }));
vi.mock('./api', () => ({ readSession: vi.fn(), signIn: vi.fn(), signOut: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const account: Staff = { username: 'operator-support', permissions: ['operators.manage'] };

function PlayerActions() {
  const allowed = useCan('operators.manage');
  return (
    <section>
      <h1>Player records</h1>
      {allowed && <button>Revoke sessions</button>}
    </section>
  );
}

function renderConsole() {
  return render(
    <StaffConsole>
      <PlayerActions />
    </StaffConsole>,
  );
}

test('loads a staff session and exposes actions allowed by its permissions', async () => {
  vi.mocked(readSession).mockResolvedValue(account);
  renderConsole();

  expect(await screen.findByRole('heading', { name: 'Player records' })).toBeTruthy();
  expect(screen.getByText(account.username)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Revoke sessions' })).toBeTruthy();
});

test('signs in after an unauthenticated startup and shows a read-only console', async () => {
  vi.mocked(readSession).mockRejectedValue(new ApiError(401, 'Sign-in required'));
  vi.mocked(signIn).mockResolvedValue({ ...account, permissions: [] });
  const user = userEvent.setup();
  renderConsole();

  await user.type(await screen.findByLabelText('Username'), 'operator-support');
  await user.type(screen.getByLabelText('Password'), 'test-password');
  await user.click(screen.getByRole('button', { name: 'Sign in' }));

  expect(vi.mocked(signIn)).toHaveBeenCalledExactlyOnceWith('operator-support', 'test-password');
  expect(await screen.findByRole('heading', { name: 'Player records' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Revoke sessions' })).toBeNull();
});

test('returns to sign-in and clears the protected view when a session expires', async () => {
  vi.mocked(readSession).mockResolvedValue(account);
  renderConsole();
  await screen.findByRole('heading', { name: 'Player records' });

  act(() => window.dispatchEvent(new Event(sessionExpired)));

  expect(screen.getByRole('heading', { name: 'Staff sign-in' })).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Player records' })).toBeNull();
});

test('lets staff retry a session check when the Backoffice API recovers', async () => {
  vi.mocked(readSession)
    .mockRejectedValueOnce(new ApiError(503, 'Unavailable'))
    .mockResolvedValueOnce(account);
  const user = userEvent.setup();
  renderConsole();

  expect(await screen.findByText('The Backoffice API is unavailable.')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Retry' }));

  expect(await screen.findByRole('heading', { name: 'Player records' })).toBeTruthy();
  expect(vi.mocked(readSession)).toHaveBeenCalledTimes(2);
});
