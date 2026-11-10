import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';

const operatorKey = process.env.PLAYWRIGHT_SANDBOX_OPERATOR_KEY;
test.use({ trace: 'off' });
test.skip(!operatorKey || !process.env.PLAYWRIGHT_BASE_URL, 'Requires a running RGS sandbox');

async function finishFeature(page: Page) {
  await page.getByRole('button', { name: 'Start free spins', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Feature Complete' })).toBeVisible({
    timeout: 150_000,
  });
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Spin', exact: true })).toBeEnabled();
}

test('recovers a Feature Buy after a lost response and replays it without changing the balance', async ({
  page,
}) => {
  test.setTimeout(360_000);
  const reference = `browser-${randomUUID()}`;
  async function operator(method: string, data: object) {
    const response = await page.request.post(`/rpc/rgs.v1.OperatorService/${method}`, {
      data,
      headers: {
        Authorization: `Bearer ${operatorKey}`,
        'Connect-Protocol-Version': '1',
      },
    });
    expect(response.ok()).toBe(true);
    return response;
  }
  await operator('PublishOffer', {
    key: reference,
    title: 'Frosted Feast',
    skin: 'frosted-feast',
    baseBetsMinor: ['50', '100'],
    modes: ['GAME_MODE_NORMAL', 'GAME_MODE_DOUBLE_CHANCE', 'GAME_MODE_FEATURE_BUY'],
  });
  const launch = await operator('Launch', { offerKey: reference, playerReference: reference });
  const { launchToken } = (await launch.json()) as { launchToken: string };

  await page.goto(`/?skin=harvest-haven#launch=${launchToken}`);
  const spin = page.getByRole('button', { name: 'Spin', exact: true });
  await expect(spin).toBeEnabled();
  await expect(page.locator('main')).toHaveAttribute('data-skin', 'frosted-feast');
  expect(new URL(page.url()).hash).toBe('');
  const balance = page.getByLabel('Sandbox credits');
  await expect(balance).toHaveText('$10000.00');

  const spinRoute = '**/rgs.v1.PlayerService/Spin';
  await page.route(
    spinRoute,
    async (route) => {
      const upstream = await route.fetch();
      expect(upstream.ok()).toBe(true);
      await route.abort();
    },
    { times: 1 },
  );
  const first = page.waitForRequest((req) => req.url().endsWith('/rgs.v1.PlayerService/Spin'));
  await page.getByRole('button', { name: /BUY FEATURE/ }).click();
  await page.getByRole('button', { name: 'Buy free spins', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(spin).toBeDisabled();

  // Reload tests that the browser retains the original ID even without the round response.
  await page.reload();
  const retry = page.waitForRequest((req) => req.url().endsWith('/rgs.v1.PlayerService/Spin'));
  await page.getByRole('button', { name: 'Check pending round' }).click();
  const firstBody = (await first).postDataBuffer();
  const retryBody = (await retry).postDataBuffer();
  expect(!!firstBody && !!retryBody && firstBody.equals(retryBody)).toBe(true);
  await finishFeature(page);

  const history = await operator('ListOperatorRounds', { playerReference: reference });
  const { rounds } = (await history.json()) as { rounds: { payoutMinor?: string }[] };
  expect(rounds).toHaveLength(1);
  const settled = `$${(9900 + Number(rounds[0].payoutMinor ?? 0) / 100).toFixed(2)}`;
  await expect(balance).toHaveText(settled);

  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Open round history', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Round history' });
  await expect(dialog.getByText('Feature Buy · Settled')).toBeVisible();
  await expect(dialog.locator('time')).toHaveAttribute('datetime', /^\d{4}-\d{2}-\d{2}T/);
  await dialog.getByRole('button', { name: 'Replay', exact: true }).click();
  await expect(page.getByText('Playing replay')).toBeVisible();
  await expect(spin).toBeEnabled({ timeout: 150_000 });
  await expect(balance).toHaveText(settled);
});
