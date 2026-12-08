import { RoundStatus } from '@wagerweave/contracts/rgs';
import { afterEach, expect, test, vi } from 'vitest';
import { read, readRounds, sessionExpired, write } from './api';

afterEach(() => vi.unstubAllGlobals());

test('sends a fresh CSRF token with a limit update', async () => {
  const fetchMock = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ token: 'csrf-token', headerName: 'X-Staff-CSRF' }))
    .mockResolvedValueOnce(Response.json({ id: 'limit-id' }));
  vi.stubGlobal('fetch', fetchMock);
  const change = { playerReference: 'test-player', maxWagerMinor: 125 };

  await expect(write('/operators/one/limits', change, 'PUT')).resolves.toEqual({ id: 'limit-id' });
  expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/backoffice/csrf', {
    cache: 'no-store',
    signal: undefined,
  });
  expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/backoffice/operators/one/limits', {
    method: 'PUT',
    headers: expect.any(Headers),
    body: JSON.stringify(change),
    cache: 'no-store',
  });
  const mutationHeaders = new Headers(fetchMock.mock.calls[1][1]?.headers);
  expect(mutationHeaders.get('X-Staff-CSRF')).toBe('csrf-token');
  expect(mutationHeaders.get('Content-Type')).toBe('application/json');
});

test('preserves exact minor-unit amounts when decoding round history', async () => {
  const signal = new AbortController().signal;
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
    Response.json({
      rounds: [{ id: 'round-id', status: 'ROUND_STATUS_SETTLED', wagerMinor: '9007199254740993' }],
    }),
  );
  vi.stubGlobal('fetch', fetchMock);

  const page = await readRounds('/operators/one/rounds', signal);

  expect(page.rounds).toMatchObject([
    { id: 'round-id', status: RoundStatus.SETTLED, wagerMinor: 9007199254740993n },
  ]);
  expect(fetchMock).toHaveBeenCalledExactlyOnceWith('/api/backoffice/operators/one/rounds', {
    cache: 'no-store',
    signal,
  });
});

test.each([
  { path: '/operators', expires: true },
  { path: '/session', expires: false },
])('handles an unauthenticated response from $path', async ({ path, expires }) => {
  const staffWindow = new EventTarget();
  const onExpiry = vi.fn();
  staffWindow.addEventListener(sessionExpired, onExpiry);
  vi.stubGlobal('window', staffWindow);
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 401 })),
  );

  await expect(read(path)).rejects.toMatchObject({ status: 401 });
  expect(onExpiry).toHaveBeenCalledTimes(expires ? 1 : 0);
});

test('returns the validation detail from a rejected write', async () => {
  const detail = 'Provide a stake cap or block.';
  const fetchMock = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ token: 'csrf-token', headerName: 'X-CSRF-TOKEN' }))
    .mockResolvedValueOnce(
      Response.json(
        { detail },
        { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
      ),
    );
  vi.stubGlobal('fetch', fetchMock);

  await expect(write('/operators/one/limits', {}, 'PUT')).rejects.toMatchObject({
    status: 400,
    message: detail,
  });
});

test('stops a write if the CSRF request fails', async () => {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 503 }));
  vi.stubGlobal('fetch', fetchMock);

  await expect(write('/operators/one/limits', {}, 'PUT')).rejects.toMatchObject({ status: 503 });
  expect(fetchMock).toHaveBeenCalledExactlyOnceWith('/api/backoffice/csrf', { cache: 'no-store' });
});

test('shows a missing record message when a 404 carries an unreadable problem response', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>().mockResolvedValue(
      new Response('invalid response', {
        status: 404,
        headers: { 'Content-Type': 'application/problem+json' },
      }),
    ),
  );

  await expect(read('/rounds/missing')).rejects.toMatchObject({
    status: 404,
    message: 'This record could not be found.',
  });
});
