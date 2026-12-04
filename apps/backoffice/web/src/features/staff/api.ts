import { csrfRequest, read } from '../../lib/api';

export type StaffPermission =
  'games.manage' | 'operators.manage' | 'promotions.manage' | 'limits.manage';

export interface Staff {
  username: string;
  permissions: StaffPermission[];
}

export function readSession(signal?: AbortSignal) {
  return read<Staff>('/session', signal);
}

export async function signIn(username: string, password: string) {
  await csrfRequest('/login', {
    method: 'POST',
    body: new URLSearchParams({ username, password }),
  });
  return readSession();
}

export function signOut() {
  return csrfRequest('/logout', { method: 'POST' });
}
