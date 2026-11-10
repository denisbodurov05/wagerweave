import { test, expect, type Page } from '@playwright/test';

async function load(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Spin', exact: true })).toBeEnabled();
}

async function assertCanvasPixels(page: Page) {
  const screenshot = await page.locator('canvas').screenshot();
  const colors = await page.evaluate(
    async (data) => {
      const img = new Image();
      img.src = data;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = 80;
      canvas.height = 80;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0, 80, 80);
      const pixels = ctx.getImageData(0, 0, 80, 80).data;
      const values = new Set<string>();
      for (let i = 0; i < pixels.length; i += 4)
        values.add(`${pixels[i]},${pixels[i + 1]},${pixels[i + 2]}`);
      return values.size;
    },
    `data:image/png;base64,${screenshot.toString('base64')}`,
  );
  expect(colors).toBeGreaterThan(500);
}

test('loads assets, adjusts the bet directly and opens accessible menus', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const failures: string[] = [];
  page.on('response', (response) => {
    if (response.url().includes('/skins/') && response.status() >= 400)
      failures.push(response.url());
  });
  await load(page);
  await assertCanvasPixels(page);
  await page.screenshot({ path: 'test-results/desktop.png' });
  await page.getByRole('button', { name: 'Increase bet', exact: true }).click();
  await expect(page.getByLabel('Current wager')).toHaveText('$2.00');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Decrease bet', exact: true }).click();
  await expect(page.getByLabel('Current wager')).toHaveText('$1.00');
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe('');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  const sfx = page.getByRole('slider', { name: 'Sound effects volume' });
  const soundtrack = page.getByRole('slider', { name: 'Soundtrack volume' });
  await sfx.fill('25');
  await expect(sfx).toHaveValue('25');
  await expect(soundtrack).toHaveValue('50');
  await soundtrack.fill('75');
  await expect(sfx).toHaveValue('25');
  await expect(soundtrack).toHaveValue('75');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Rules', exact: true }).click();
  await expect(page.getByRole('list', { name: 'Standard symbol payouts' })).toBeVisible();
  const previous = page.getByRole('button', { name: 'Previous', exact: true });
  const next = page.getByRole('button', { name: 'Next', exact: true });
  await expect(previous).toBeDisabled();
  await next.click();
  await expect(page.getByRole('heading', { name: 'How tumbles work' })).toBeVisible();
  await page.getByRole('button', { name: 'Free spins', exact: true }).click();
  await expect(page.getByRole('list', { name: 'Possible multiplier values' })).toContainText(
    'X100',
  );
  await expect(
    page.getByRole('list', { name: 'Possible multiplier values' }).locator('img'),
  ).toHaveCount(13);
  await page
    .getByRole('dialog', { name: 'Game Rules' })
    .getByRole('button', { name: 'Autoplay', exact: true })
    .click();
  await expect(next).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(errors).toEqual([]);
  expect(failures).toEqual([]);
});

test('spins through real gRPC-Web and stays locked until playback completes', async ({ page }) => {
  await load(page);
  const request = page.waitForRequest((req) => req.url().endsWith('/tumble.v1.TumbleService/Spin'));
  await page.getByRole('button', { name: 'Spin', exact: true }).click();
  expect((await request).headers()['content-type']).toContain('application/grpc-web');
  await expect(page.getByRole('button', { name: 'Spin', exact: true })).toBeDisabled();
  // Natural features must also be acknowledged, without hiding any payout.
  const end = Date.now() + 45_000;
  while (Date.now() < end) {
    const next = page.getByRole('button', { name: /^(Continue|Start free spins)$/ });
    if (await next.isVisible()) await next.click();
    if (await page.getByRole('button', { name: 'Spin', exact: true }).isEnabled()) break;
    await page.waitForTimeout(100);
  }
  await expect(page.getByRole('button', { name: 'Spin', exact: true })).toBeEnabled();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('confirms a Feature Buy and replays it from timestamped demo history', async ({ page }) => {
  test.setTimeout(360_000);
  let wagers = 0;
  page.on('request', (request) => {
    if (request.url().endsWith('/tumble.v1.TumbleService/Spin')) wagers++;
  });
  await load(page);
  await page.getByRole('button', { name: /BUY FEATURE/ }).click();
  const purchase = page.getByRole('dialog', { name: 'Buy Feature' });
  await expect(purchase).toBeVisible();
  await expect(purchase.getByText('$100.00', { exact: true })).toBeVisible();
  await expect(purchase.getByText('10', { exact: true })).toBeVisible();
  await expect(purchase.getByRole('button', { name: 'Cancel', exact: true })).toBeFocused();
  await purchase.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByLabel('Demo credits')).toHaveText('$10000.00');
  await page.getByRole('button', { name: /BUY FEATURE/ }).click();
  await purchase.getByRole('button', { name: 'Buy free spins', exact: true }).click();
  const payout = page.getByRole('dialog', { name: 'Feature Complete' });
  async function finishFeature() {
    await expect(page.getByRole('dialog', { name: 'Free Spins', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Start free spins', exact: true }).click();
    await expect(payout).toBeVisible({ timeout: 150_000 });
    const winnings = await payout.getByText(/^\$\d+\.\d{2}$/).innerText();
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Spin', exact: true })).toBeEnabled();
    return winnings;
  }
  async function openHistory() {
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Open round history', exact: true }).click();
    return page.getByRole('dialog', { name: 'Round history' });
  }
  const winnings = await finishFeature();
  const credits = page.getByLabel('Demo credits');
  const balance = (await credits.textContent())!;
  const history = await openHistory();
  await expect(history.getByText('Feature Buy · Settled')).toBeVisible();
  await expect(history.locator('time')).toHaveAttribute('datetime', /^\d{4}-\d{2}-\d{2}T/);
  const timestamp = (await history.locator('time').getAttribute('datetime'))!;
  const replay = history.getByRole('button', { name: 'Replay', exact: true });
  const stopReplay = page.getByRole('button', { name: 'Stop replay' });
  const freeSpins = page.getByText('Free spins left', { exact: true });
  await replay.click();
  await expect(freeSpins).toBeVisible();
  await stopReplay.click();
  await expect(stopReplay).toHaveCount(0);
  await expect(freeSpins).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Spin', exact: true })).toBeEnabled();
  await expect(credits).toHaveText(balance);

  await openHistory();
  await replay.click();
  await expect(page.getByText('Playing replay')).toBeVisible();
  await expect(payout).toBeVisible({ timeout: 150_000 });
  await expect(payout.getByText(winnings, { exact: true })).toBeVisible();
  await stopReplay.click({ trial: true });
  await expect(payout).toBeHidden({ timeout: 8000 });
  await expect(page.getByRole('button', { name: 'Spin', exact: true })).toBeEnabled();
  await expect(credits).toHaveText(balance);
  expect(wagers).toBe(1);

  await page.reload();
  await expect(page.getByRole('button', { name: 'Spin', exact: true })).toBeEnabled();
  await openHistory();
  await expect(history.getByRole('listitem')).toHaveCount(1);
  await expect(history.locator('time')).toHaveAttribute('datetime', timestamp);
});

test('resizes without replacing the canvas and fits mobile controls', async ({ page }) => {
  await load(page);
  const canvas = await page.locator('canvas').elementHandle();
  for (const viewport of [
    { width: 1024, height: 768 },
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(viewport);
    await page.waitForTimeout(150);
    expect(await canvas?.evaluate((el) => el.isConnected)).toBe(true);
    await assertCanvasPixels(page);
    for (const name of ['Spin', 'Increase bet', 'Decrease bet', 'Settings', 'Rules']) {
      const bounds = await page.getByRole('button', { name, exact: true }).boundingBox();
      expect(bounds).not.toBeNull();
      expect(bounds!.x).toBeGreaterThanOrEqual(0);
      expect(bounds!.y).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(viewport.width);
      expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(viewport.height);
    }
    await page.screenshot({
      path: `test-results/viewport-${viewport.width}x${viewport.height}.png`,
    });
  }
});

test('network failure restores demo credits and displays an actionable error', async ({ page }) => {
  await load(page);
  await page.route('**/tumble.v1.TumbleService/Spin', (route) => route.abort());
  await page.getByRole('button', { name: 'Spin', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByLabel('Demo credits')).toHaveText('$10000.00');
  await expect(page.getByRole('button', { name: 'Spin', exact: true })).toBeEnabled();
});
