import { afterEach, expect, test, vi } from 'vitest';
import { requestLaunch } from './launch';

const offerKey = 'plinko-demo';
const playerReference = 'player + café';

afterEach(() => vi.unstubAllGlobals());

test.each([
  'http://127.0.0.1:8081/?game=plinko#launch=issued-token',
  'https://games.wagerweave.test/?game=plinko#launch=issued-token',
])('uses the game URL issued by the mock operator at %s', async (launchUrl) => {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ launchUrl }));
  vi.stubGlobal('fetch', fetchMock);

  await expect(requestLaunch(offerKey, playerReference)).resolves.toBe(launchUrl);
  expect(fetchMock).toHaveBeenCalledExactlyOnceWith('/api/launches', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ offerKey, playerReference }),
    signal: expect.any(AbortSignal),
  });
});

test('reports an operator rejection as a failed launch', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 404 })),
  );

  await expect(requestLaunch(offerKey, playerReference)).rejects.toThrow(
    'The mock operator rejected the launch.',
  );
});

test.each(['/game#launch=issued-token', 'file:///local-demo', 'data:text/plain,game', undefined])(
  'rejects an unusable launch URL %s',
  async (launchUrl) => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(Response.json({ launchUrl })));

    await expect(requestLaunch(offerKey, playerReference)).rejects.toThrow();
  },
);
