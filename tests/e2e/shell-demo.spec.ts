import { expect, test } from '@playwright/test';

test.use({ reducedMotion: 'reduce' });

test('plays both Shell modes and restores the wallet and history', async ({ page }) => {
  await page.addInitScript(() => {
    const bytes = [255, 2, 1];
    const original = crypto.getRandomValues.bind(crypto);
    Object.defineProperty(crypto, 'getRandomValues', {
      value(buffer: Uint8Array<ArrayBuffer>) {
        if (buffer instanceof Uint8Array && buffer.length === 1 && bytes.length > 0) {
          buffer[0] = bytes.shift()!;
          return buffer;
        }
        return original(buffer);
      },
    });
  });
  await page.goto('/?game=shell&demo=1');

  const game = page.getByRole('main', { name: 'Shell' });
  const controls = game.getByRole('region', { name: 'Bet controls' });
  const status = game.getByRole('region', { name: 'Shell table' }).getByRole('status');
  const shuffle = controls.getByRole('button', { name: 'Shuffle cups', exact: true });
  const twoBalls = controls.getByRole('button', { name: '2 balls', exact: true });
  const balance = game.locator('.shell-account dd').first();
  const historyTool = game.getByRole('button', { name: 'Open round history' });
  const history = game.getByRole('dialog', { name: 'Round history' });

  await expect(balance).toHaveText('$100.00');
  await expect(controls.getByText('Bet', { exact: true })).toBeVisible();
  await expect(controls.locator('output')).toHaveText('$1.00');
  await historyTool.click();
  await expect(history.getByText('Your completed rounds will appear here.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(game.getByRole('navigation', { name: 'Game tools' }).getByRole('button')).toHaveText(
    ['', '', ''],
  );

  await shuffle.click();
  await expect(twoBalls).toBeDisabled();
  await expect(balance).toHaveText('$99.00');
  await expect(status).toHaveText('Choose a cup');
  // The one-ball preview starts in the middle. The independent draw puts it on the right.
  await page.keyboard.press('3');
  await expect(status).toContainText('You found a ball');
  await expect(balance).toHaveText('$101.88');

  await twoBalls.click();
  await expect(twoBalls).toHaveAttribute('aria-pressed', 'true');
  await controls.getByRole('button', { name: 'Increase bet' }).click();
  await expect(controls.locator('output')).toHaveText('$2.00');
  await expect(controls.getByText('$2.88 on a hit')).toBeVisible();
  await shuffle.click();
  await expect(status).toHaveText('Choose a cup');
  await game.getByRole('button', { name: 'Choose the middle cup' }).click();
  await expect(status).toHaveText('Empty cup');
  await expect(balance).toHaveText('$99.88');

  const saved = await page.evaluate(() => {
    const key = 'wagerweave.shell.demo.v1';
    const ledger = sessionStorage.getItem(key);
    if (ledger !== null) {
      sessionStorage.setItem('wagerweave.cup-shuffle.demo.v1', ledger);
      sessionStorage.removeItem(key);
    }
    return ledger;
  });
  expect(saved).not.toBeNull();
  await page.reload();
  await expect(balance).toHaveText('$99.88');
  await historyTool.click();
  const secondRound = history.getByRole('list', { name: 'Cups in round 2' });
  await expect(secondRound.locator('[data-ball="true"]')).toHaveCount(2);
  await expect(
    secondRound.getByRole('listitem', { name: 'middle cup, empty, your pick' }),
  ).toBeVisible();
  await expect(
    history
      .getByRole('list', { name: 'Cups in round 1' })
      .getByRole('listitem', { name: 'right cup, ball, your pick' }),
  ).toBeVisible();
});

test.describe('on a short phone', () => {
  test.use({ viewport: { width: 320, height: 480 }, isMobile: true, hasTouch: true });

  test('shows all three cups above the betting controls without WebGL', async ({ page }) => {
    await page.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext;
      Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
        value(this: HTMLCanvasElement, type: string, ...args: unknown[]) {
          return type === 'webgl2' ? null : Reflect.apply(getContext, this, [type, ...args]);
        },
      });
    });
    await page.goto('/?game=shell&demo=1');

    const cups = page.locator('.shell-flat-cup');
    await expect(cups).toHaveCount(3);
    for (const cup of await cups.all()) await expect(cup).toBeInViewport({ ratio: 1 });

    const stage = await page.getByRole('region', { name: 'Shell table' }).boundingBox();
    const controls = await page.getByRole('region', { name: 'Bet controls' }).boundingBox();
    expect(stage!.y + stage!.height).toBeLessThan(controls!.y);
  });
});
