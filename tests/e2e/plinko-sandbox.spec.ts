import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

const operatorKey = process.env.PLAYWRIGHT_SANDBOX_OPERATOR_KEY;
const lobbyUrl = process.env.PLAYWRIGHT_OPERATOR_SANDBOX_URL;
test.use({ trace: 'off', reducedMotion: 'reduce' });
test.skip(
  !operatorKey || !lobbyUrl || !process.env.PLAYWRIGHT_BASE_URL,
  'Requires the Operator Sandbox and a Plinko-enabled RGS sandbox',
);

test('launches Plinko from the operator lobby and recovers a tracked batch', async ({ page }) => {
  const reference = `plinko-${randomUUID()}`;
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
    title: 'Plinko QA',
    game: 'plinko',
    skin: 'plinko',
    baseBetsMinor: ['100', '210'],
    modes: ['GAME_MODE_NORMAL'],
  });
  await page.goto(lobbyUrl!);
  await page.getByLabel('Offer key').fill(reference);
  await page.getByLabel('Player reference').fill(reference);
  await page.getByRole('button', { name: 'Launch game' }).click();

  const iframe = page.locator('iframe[title="Sandbox game"]');
  const game = iframe.contentFrame();
  const credits = game.getByLabel('Sandbox credits');
  const stake = game.getByRole('spinbutton', { name: 'Bet per ball' });
  await expect(credits).toHaveText('$10000.00');
  const frame = await (await iframe.elementHandle())?.contentFrame();
  if (!frame) throw new Error('Missing game iframe');
  expect(new URL(frame.url()).hash).toBe('');

  await stake.fill('2.10');
  await game.getByRole('button', { name: 'High', exact: true }).click();
  await game.getByRole('combobox', { name: 'Lines' }).selectOption('16');
  await game.getByRole('group', { name: 'Balls' }).getByRole('button', { name: '2' }).click();

  const isSpin = (request: { url(): string }) =>
    request.url().endsWith('/rgs.v1.PlayerService/Spin');
  await page.route(
    '**/rgs.v1.PlayerService/Spin',
    async (route) => {
      const upstream = await route.fetch();
      expect(upstream.ok()).toBe(true);
      await route.abort();
    },
    { times: 1 },
  );
  const initial = page.waitForRequest(isSpin);
  await game.getByRole('button', { name: 'Drop 2 balls' }).click();
  await expect(game.getByRole('button', { name: 'Check pending round' })).toBeEnabled();
  await frame.goto(frame.url());

  const recovered = page.waitForRequest(isSpin);
  await game.getByRole('button', { name: 'Check pending round' }).click();
  const firstBody = (await initial).postDataBuffer();
  const recoveredBody = (await recovered).postDataBuffer();
  expect(!!firstBody && !!recoveredBody && firstBody.equals(recoveredBody)).toBe(true);
  await expect(stake).toHaveValue('2.10');
  await expect(game.getByRole('button', { name: 'Drop 2 balls' })).toBeEnabled();

  const response = await operator('ListOperatorRounds', { playerReference: reference });
  const { rounds } = (await response.json()) as {
    rounds: { game: string; status: string; wagerMinor: string; payoutMinor: string }[];
  };
  expect(rounds).toHaveLength(1);
  expect(rounds[0]).toMatchObject({
    game: 'plinko',
    status: 'ROUND_STATUS_SETTLED',
    wagerMinor: '420',
  });
  const expectedBalance = `$${((1_000_000 - 420 + Number(rounds[0].payoutMinor)) / 100).toFixed(2)}`;
  await expect(credits).toHaveText(expectedBalance);

  await frame.goto(frame.url());
  await expect(credits).toHaveText(expectedBalance);
  await game.getByRole('button', { name: 'History', exact: true }).click();
  const history = game.getByRole('dialog', { name: 'Round history' });
  const entry = history.getByRole('listitem');
  await expect(entry).toHaveCount(1);
  await expect(entry).toContainText('16 lines · High · 2 balls');
  await expect(entry).toContainText('Bet $4.20');
  await expect(entry.locator('time')).toHaveAttribute('datetime', /^\d{4}-\d{2}-\d{2}T/);
});
