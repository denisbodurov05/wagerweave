import { Code, ConnectError } from '@connectrpc/connect';
import { GameMode } from '@wagerweave/contracts';
import { SpireRisk } from '@wagerweave/contracts/mines';
import { Risk } from '@wagerweave/contracts/plinko';
import { RoundStatus } from '@wagerweave/contracts/rgs';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { openSandbox } from './sandbox';

const api = vi.hoisted(() => ({
  redeemLaunch: vi.fn(),
  getSession: vi.fn(),
  getRound: vi.fn(),
  spin: vi.fn(),
}));

vi.mock('@connectrpc/connect', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@connectrpc/connect')>()),
  createClient: () => api,
}));

const sessionKey = 'wagerweave.sandbox.session';
const pendingKey = 'wagerweave.sandbox.pending';
const storage = new Map<string, string>();
const browser = {
  location: new URL('https://games.wagerweave.test/'),
  history: { state: null, replaceState: vi.fn() },
};
const session = {
  balanceMinor: 1_000_000n,
  offer: {
    game: 'plinko',
    wagers: [{ mode: GameMode.NORMAL, baseBetMinor: 100n, wagerMinor: 100n }],
  },
};
const round = { summary: { id: 'settled-round', status: RoundStatus.SETTLED } };

beforeEach(() => {
  vi.resetAllMocks();
  storage.clear();
  storage.set(sessionKey, 'saved-session');
  browser.location = new URL('https://games.wagerweave.test/');
  vi.stubGlobal('window', browser);
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });
  vi.stubEnv('VITE_RPC_BASE_URL', '/rpc');
  api.getSession.mockResolvedValue({ session });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test('redeems a launch, replacing the old session and removing the launch token from the URL', async () => {
  browser.location = new URL('https://games.wagerweave.test/?demo=1&game=plinko#launch=issued');
  storage.set(pendingKey, 'old-round');
  api.redeemLaunch.mockResolvedValue({ session, sessionToken: 'issued-session' });

  await expect(openSandbox()).resolves.toMatchObject({ session });

  expect(api.redeemLaunch).toHaveBeenCalledExactlyOnceWith(
    { launchToken: 'issued' },
    expect.objectContaining({ timeoutMs: 10_000 }),
  );
  expect(storage.get(sessionKey)).toBe('issued-session');
  expect(storage.has(pendingKey)).toBe(false);
  expect(browser.history.replaceState).toHaveBeenCalledExactlyOnceWith(null, '', '/?game=plinko');
});

test('opens guest play without using an existing operator session when demo is requested', async () => {
  browser.location = new URL('https://games.wagerweave.test/?demo=1');
  const fetchMock = vi
    .fn<typeof fetch>()
    .mockResolvedValue(Response.json({ mode: 'sandbox', demo: true }));
  vi.stubGlobal('fetch', fetchMock);

  await expect(openSandbox()).resolves.toBeNull();

  expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
    'https://games.wagerweave.test/rpc/healthz',
    expect.objectContaining({ signal: expect.any(AbortSignal) }),
  );
  expect(api.getSession).not.toHaveBeenCalled();
  expect(storage.get(sessionKey)).toBe('saved-session');
});

test('clears a bet that the operator refused at admission', async () => {
  api.spin.mockRejectedValueOnce(new ConnectError('Play is blocked', Code.PermissionDenied));
  const sandbox = await openSandbox();
  if (!sandbox) throw new Error('Expected to open the saved sandbox session');

  await expect(sandbox.spin({ mode: GameMode.NORMAL, bet: 1 })).rejects.toThrow('Play is blocked');
  expect(sandbox.hasPending()).toBe(false);
  expect(storage.has(pendingKey)).toBe(false);
  await expect(sandbox.resume()).rejects.toThrow('There is no pending round to check');
  expect(api.spin).toHaveBeenCalledTimes(1);
});

test.each([
  { game: 'plinko', options: { plinkoOptions: { rows: 8, risk: Risk.HIGH, balls: 2 } } },
  { game: 'spire', options: { spireRisk: SpireRisk.HIGH } },
])(
  'resubmits the same $game wager after reloading following a lost response',
  async ({ game, options }) => {
    api.getSession.mockResolvedValue({
      session: { ...session, offer: { ...session.offer, game } },
    });
    api.spin
      .mockRejectedValueOnce(new ConnectError('Reply lost', Code.Unavailable))
      .mockResolvedValueOnce({ round });
    const sandbox = await openSandbox();
    if (!sandbox) throw new Error('Expected to open the saved sandbox session');
    const wager = {
      mode: GameMode.NORMAL,
      bet: 1,
      ...options,
    };

    await expect(sandbox.spin(wager)).rejects.toThrow('Reply lost');
    expect(sandbox.hasPending()).toBe(true);
    await expect(sandbox.spin(wager)).rejects.toThrow('Check the pending round');
    expect(api.spin).toHaveBeenCalledTimes(1);

    const reopened = await openSandbox();
    if (!reopened) throw new Error('Expected to reopen the saved sandbox session');
    await expect(reopened.resume()).resolves.toEqual({ round, balanceMinor: session.balanceMinor });

    const request = api.spin.mock.calls[0][0];
    expect(request).toMatchObject({
      requestId: expect.any(String),
      baseBetMinor: 100n,
      ...options,
    });
    expect(api.spin.mock.calls[1][0]).toEqual(request);
    expect(reopened.hasPending()).toBe(false);
    expect(storage.has(pendingKey)).toBe(false);
  },
);

test.each([
  ['pending', RoundStatus.PENDING],
  ['settled', RoundStatus.SETTLED],
] as const)('checks a %s round and returns the live wallet balance', async (_label, status) => {
  const liveBalance = 1_049_900n;
  const savedRound = {
    summary: { id: 'accepted-round', status },
    balanceAfterMinor: 999_900n,
  };
  api.getSession
    .mockResolvedValueOnce({
      session: { ...session, pendingRound: { id: 'accepted-round' } },
    })
    .mockResolvedValueOnce({
      session: { ...session, balanceMinor: liveBalance },
    });
  api.getRound.mockResolvedValue({ round: savedRound });
  const sandbox = await openSandbox();
  if (!sandbox) throw new Error('Expected to open the saved sandbox session');

  expect(sandbox.hasPending()).toBe(true);
  await expect(sandbox.resume()).resolves.toEqual({ round: savedRound, balanceMinor: liveBalance });

  expect(api.getRound).toHaveBeenCalledExactlyOnceWith(
    { roundId: 'accepted-round' },
    expect.objectContaining({ headers: { Authorization: 'Bearer saved-session' } }),
  );
  expect(api.spin).not.toHaveBeenCalled();
  expect(sandbox.hasPending()).toBe(status === RoundStatus.PENDING);
});
