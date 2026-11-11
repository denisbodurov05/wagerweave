import { expect, test, type Page } from '@playwright/test';
import { create, fromBinary, toBinary } from '@bufbuild/protobuf';
import {
  GetRoundResponseSchema,
  MoveRequestSchema,
  MoveResponseSchema,
  SnapshotSchema,
  StartRequestSchema,
  StartResponseSchema,
  Status,
  Variant,
  type Snapshot,
} from '@wagerweave/contracts/mines';

async function mockMines(
  page: Page,
  mode: 'safe' | 'bust' | 'lost-cashout' | 'lost-move' = 'safe',
) {
  let round: Snapshot | undefined;
  let lost = false;
  const calls = { starts: 0, cashouts: 0, bets: [] as number[], picks: [] as number[][] };
  const payout = (bet: bigint, mines: number, count: number) => {
    let numerator = bet * 96n,
      denominator = 100n;
    for (let pick = 0; pick < count; pick++) {
      numerator *= BigInt(25 - pick);
      denominator *= BigInt(25 - mines - pick);
    }
    return numerator / denominator;
  };
  await page.route('**/rpc/mines.v1.MinesService/*', async (route) => {
    const method = route.request().url().split('/').at(-1);
    const body = route.request().postDataBuffer()!.subarray(5);
    let payload: Uint8Array;
    if (method === 'Start') {
      const request = fromBinary(StartRequestSchema, body);
      expect(request.variant).toBe(Variant.CASINO);
      expect(round?.status).not.toBe(Status.ACTIVE);
      calls.starts++;
      calls.bets.push(Number(request.betMinor));
      calls.picks.push([]);
      round = create(SnapshotSchema, {
        roundId: request.requestId,
        version: 1,
        betMinor: request.betMinor,
        mineCount: request.mineCount,
        status: Status.ACTIVE,
        nextPayoutMinor: payout(request.betMinor, request.mineCount, 1),
      });
      payload = toBinary(StartResponseSchema, create(StartResponseSchema, { round }));
    } else if (method === 'Move') {
      const request = fromBinary(MoveRequestSchema, body);
      expect(request.roundId).toBe(round?.roundId);
      expect(request.version).toBe(round?.version);
      round!.version++;
      if (request.action.case === 'tile') {
        expect(round!.picks).not.toContain(request.action.value);
        calls.picks.at(-1)!.push(request.action.value);
        round!.picks.push(request.action.value);
        round!.payoutMinor = payout(round!.betMinor, round!.mineCount, round!.picks.length);
        round!.nextPayoutMinor =
          round!.picks.length === 25 - round!.mineCount
            ? 0n
            : payout(round!.betMinor, round!.mineCount, round!.picks.length + 1);
        if (round!.picks.length === 25 - round!.mineCount) round!.status = Status.CASHED_OUT;
        if (mode === 'bust') {
          round!.status = Status.BUST;
          round!.mineTiles = [request.action.value];
          round!.payoutMinor = 0n;
        }
        if (mode === 'lost-move' && !lost) {
          lost = true;
          await route.fulfill({ status: 503, body: 'Move response lost.' });
          return;
        }
      } else {
        calls.cashouts++;
        round!.status = Status.CASHED_OUT;
        if (mode === 'lost-cashout') {
          await route.fulfill({ status: 503, body: 'Cashout response lost.' });
          return;
        }
      }
      payload = toBinary(MoveResponseSchema, create(MoveResponseSchema, { round }));
    } else {
      payload = toBinary(GetRoundResponseSchema, create(GetRoundResponseSchema, { round }));
    }
    const frame = (data: Uint8Array, flag = 0) => {
      const header = Buffer.alloc(5);
      header[0] = flag;
      header.writeUInt32BE(data.length, 1);
      return Buffer.concat([header, data]);
    };
    await route.fulfill({
      headers: { 'content-type': 'application/grpc-web+proto' },
      body: Buffer.concat([frame(payload), frame(Buffer.from('grpc-status: 0\r\n'), 128)]),
    });
  });
  await page.goto('/?game=mines');
  return calls;
}

test('Mines uses the Spire menu structure and fits desktop, mobile, and landscape', async ({
  page,
}) => {
  await mockMines(page);
  await expect(page.getByText('Choose your stake and start a round')).toHaveCount(0);
  await expect(page.getByText('Wagerweave Originals')).toHaveCount(0);
  await expect(page.getByLabel('Round payouts')).toBeHidden();
  await page.screenshot({ path: test.info().outputPath('mines-menu-desktop.png') });
  for (const [width, height] of [
    [1440, 900],
    [1280, 648],
    [1024, 480],
    [940, 529],
    [768, 550],
    [390, 844],
    [320, 704],
    [568, 320],
  ]) {
    await page.setViewportSize({ width, height });
    const fit = await page.locator('.casino-mines-game').evaluate((root) => {
      const panel = root.querySelector('.mines-panel')!.getBoundingClientRect();
      const header = root.querySelector('.mines-header')!.getBoundingClientRect();
      const tools = root.querySelector('.mines-menu-tools')!.getBoundingClientRect();
      const wallet = root.querySelector('.spire-wallet')!.getBoundingClientRect();
      const board = root.querySelector('.mines-board')!.getBoundingClientRect();
      const boardFrame = root.querySelector('.mines-board-panel')!.getBoundingClientRect();
      const mobile = window.matchMedia('(max-width: 820px)').matches;
      const buttons = [...root.querySelectorAll('.mines-menu-tools button')];
      return {
        overflow: [root.scrollWidth - root.clientWidth, root.scrollHeight - root.clientHeight],
        headerAbove: header.bottom <= (mobile ? board.top : panel.top),
        toolsAligned: mobile
          ? tools.top >= panel.bottom &&
            buttons.every((button) => Math.abs(button.getBoundingClientRect().top - tools.top) < 1)
          : tools.left >= panel.right && Math.abs(tools.top - panel.top) < 1,
        walletPositioned: mobile
          ? wallet.bottom <= panel.top &&
            (!window.matchMedia('(orientation: portrait)').matches ||
              wallet.top >= boardFrame.bottom)
          : wallet.top >= panel.bottom,
        bottom: Math.max(wallet.bottom, boardFrame.bottom, tools.bottom),
      };
    });
    expect(fit.overflow, `${width}×${height}`).toEqual([0, 0]);
    expect(fit.headerAbove && fit.toolsAligned && fit.walletPositioned).toBe(true);
    expect(fit.bottom).toBeLessThanOrEqual(height + 1);
  }
  await page.getByRole('button', { name: /^Configure/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Bet configuration' });
  await dialog.getByRole('spinbutton', { name: 'Bet amount' }).fill('2.50');
  await dialog.getByRole('combobox', { name: 'Mines', exact: true }).selectOption('5');
  await dialog.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByLabel('Wallet')).toContainText('Bet$2.50');
  await expect(page.getByRole('button', { name: /^Configure/ })).toContainText('5 mines');
});

test('Mines shows authoritative Current/Next payouts and celebrates cashout', async ({ page }) => {
  await mockMines(page);
  await page.getByRole('button', { name: 'Bet', exact: true }).click();
  const payouts = page.getByLabel('Round payouts');
  await expect(payouts).toContainText('Current');
  await expect(payouts).toContainText('Next');
  await expect(payouts.locator('dd').last()).toHaveAttribute('aria-label', '1.09 times, $1.09');
  await page.getByRole('button', { name: 'Tile 1', exact: true }).click();
  await expect(payouts.locator('dd').first()).toHaveAttribute('aria-label', '1.09 times, $1.09');
  await expect(payouts.locator('dd').last()).toHaveAttribute('aria-label', '1.24 times, $1.24');
  await page.screenshot({ path: test.info().outputPath('mines-payouts-desktop.png') });
  for (const [width, height] of [
    [1024, 480],
    [390, 844],
    [390, 700],
    [375, 667],
    [360, 640],
    [320, 704],
    [568, 320],
  ]) {
    await page.setViewportSize({ width, height });
    const fit = await page.locator('.casino-mines-game').evaluate((root) => {
      const panel = root.querySelector('.mines-panel')!;
      const board = root.querySelector('.mines-board-panel')!.getBoundingClientRect();
      const header = root.querySelector('.mines-header')!.getBoundingClientRect();
      const wallet = root.querySelector('.spire-wallet')!.getBoundingClientRect();
      const menu = panel.getBoundingClientRect();
      const portrait = window.matchMedia('(max-width: 820px) and (orientation: portrait)').matches;
      return {
        overflow: [
          root.scrollWidth - root.clientWidth,
          root.scrollHeight - root.clientHeight,
          panel.scrollHeight - panel.clientHeight,
        ],
        separated:
          !portrait ||
          (board.top >= header.bottom + 8 &&
            wallet.top >= board.bottom + 8 &&
            menu.top >= wallet.bottom + 8),
        gaps: [board.top - header.bottom, wallet.top - board.bottom, menu.top - wallet.bottom],
        tileHeight: root.querySelector('.mines-board .mines-tile')!.getBoundingClientRect().height,
      };
    });
    expect(fit.overflow, `${width}×${height}, active round: ${JSON.stringify(fit)}`).toEqual([
      0, 0, 0,
    ]);
    expect(fit.separated, `${width}×${height}, active round: ${JSON.stringify(fit)}`).toBe(true);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: test.info().outputPath('mines-payouts-mobile.png') });
  await page.getByRole('button', { name: 'Cashout', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Cashout win' })).toContainText('$1.09');
  await expect(page.getByLabel('Round payouts')).toHaveCount(0);
  await expect(page.locator('.mines-board [data-win] .spire-coin')).toHaveCount(1);
  await expect(page.locator('.spire-coin')).toHaveCount(2);
  await expect(page.getByTestId('mines-balance')).toHaveText('$10,000.09');
  await page.screenshot({ path: test.info().outputPath('mines-cashout-mobile.png') });
  for (const [width, height] of [
    [390, 844],
    [390, 700],
    [568, 320],
  ]) {
    await page.setViewportSize({ width, height });
    expect(
      await page
        .locator('.mines-panel')
        .evaluate((panel) => panel.scrollHeight - panel.clientHeight),
      `${width}×${height}, cashout`,
    ).toBe(0);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('combobox', { name: 'Mines', exact: true }).selectOption('1');
  await expect(page.getByRole('region', { name: 'Cashout win' })).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Mines', exact: true })).toHaveValue('1');
});

test('Mines plays the same bomb sequence in the menu and hit tile', async ({ page }) => {
  await mockMines(page, 'bust');
  await page.getByRole('button', { name: 'Bet', exact: true }).click();
  await page.getByRole('button', { name: 'Tile 1', exact: true }).click();
  await expect(page.getByRole('img', { name: 'Round lost' })).toBeVisible();
  await expect(page.locator('.mines-board .mines-tile-bomb')).toHaveCount(1);
  await expect(page.locator('.spire-loss .mines-tile-bomb')).toHaveCount(1);
  await expect(page.getByTestId('mines-balance')).toHaveText('$9,999.00');
  for (const [width, height] of [
    [390, 844],
    [390, 700],
    [568, 320],
  ]) {
    await page.setViewportSize({ width, height });
    expect(
      await page
        .locator('.mines-panel')
        .evaluate((panel) => panel.scrollHeight - panel.clientHeight),
      `${width}×${height}, bomb`,
    ).toBe(0);
  }
});

test('Mines waits for cashout confirmation and respects reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockMines(page, 'lost-cashout');
  await page.getByRole('button', { name: 'Bet', exact: true }).click();
  await page.getByRole('button', { name: 'Tile 1', exact: true }).click();
  await page.getByRole('button', { name: 'Cashout', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Check round', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Cashout win' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Check round', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Cashout win' })).toContainText('$1.09');
  const animations = await page
    .locator('.spire-coin-spin')
    .evaluateAll((coins) => coins.map((coin) => getComputedStyle(coin).animationName));
  expect(animations).toEqual(['none', 'none']);
  await expect(page.getByTestId('mines-balance')).toHaveText('$10,000.09');
});

async function configureMinesAuto(
  page: Page,
  options: {
    rounds?: string;
    picks?: string;
    path?: number[];
    profit?: string;
    loss?: string;
    increase?: string;
  } = {},
) {
  await page.getByRole('tab', { name: 'Auto Bet', exact: true }).click();
  await page.getByRole('button', { name: /^Auto Bet settings/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Auto Bet configuration' });
  await dialog.getByRole('spinbutton', { name: 'Rounds', exact: true }).fill(options.rounds ?? '2');
  await dialog.getByRole('spinbutton', { name: 'Cash-out picks' }).fill(options.picks ?? '2');
  if (options.profit) await dialog.getByLabel('Stop on profit ($)').fill(options.profit);
  if (options.loss) await dialog.getByLabel('Stop on loss ($)').fill(options.loss);
  if (options.increase) {
    await dialog
      .getByRole('group', { name: 'On win', exact: true })
      .getByRole('button', { name: 'Increase by' })
      .click();
    await dialog.getByLabel('On win increase (%)').fill(options.increase);
  }
  if (options.path) {
    await dialog.getByRole('switch', { name: 'Use custom path' }).click();
    // Remove the initial selection, then build the requested ordered path.
    for (const tile of [0, 1])
      await dialog.getByRole('button', { name: `Select tile ${tile + 1}`, exact: true }).click();
    for (const tile of options.path)
      await dialog.getByRole('button', { name: `Select tile ${tile + 1}`, exact: true }).click();
  }
  await dialog.getByRole('button', { name: 'Done', exact: true }).click();
  await page.getByRole('button', { name: 'Start Auto Bet', exact: true }).click();
}

test('Mines auto bets serial rounds with a repeated custom tile order and win progression', async ({
  page,
}) => {
  const calls = await mockMines(page);
  await configureMinesAuto(page, { path: [24, 4], increase: '10' });
  await expect(page.getByRole('status')).toHaveText('Auto Bet complete.', { timeout: 15000 });
  expect(calls.starts).toBe(2);
  expect(calls.cashouts).toBe(2);
  expect(calls.picks).toEqual([
    [24, 4],
    [24, 4],
  ]);
  expect(calls.bets).toEqual([100, 110]);
  await page.getByRole('button', { name: 'History', exact: true }).click();
  await expect(page.getByRole('list', { name: 'Played rounds' }).locator('li')).toHaveCount(2);
});

test('Mines random auto picks never revisit a tile', async ({ page }) => {
  const calls = await mockMines(page);
  await configureMinesAuto(page, { picks: '4' });
  await expect(page.getByRole('status')).toHaveText('Auto Bet complete.', { timeout: 20000 });
  expect(calls.picks).toHaveLength(2);
  for (const picks of calls.picks) expect(new Set(picks).size).toBe(4);
});

for (const limit of ['loss', 'profit'] as const) {
  test(`Mines stops at the configured net ${limit} limit`, async ({ page }) => {
    const calls = await mockMines(page, limit === 'loss' ? 'bust' : 'safe');
    await configureMinesAuto(page, { rounds: '10', [limit]: limit === 'loss' ? '1.00' : '0.20' });
    await expect(page.getByRole('status')).toHaveText(`Stop on ${limit} reached.`, {
      timeout: 10000,
    });
    expect(calls.starts).toBe(1);
  });
}

test('Mines stops Auto Bet on an uncertain move and recovers the same round', async ({ page }) => {
  const calls = await mockMines(page, 'lost-move');
  await configureMinesAuto(page);
  await expect(page.getByRole('status')).toHaveText(
    'Auto Bet stopped. Resolve the round before continuing.',
    { timeout: 10000 },
  );
  await page.getByRole('button', { name: 'Check round', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Cashout', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Cashout', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Cashout win' })).toBeVisible();
  expect(calls.starts).toBe(1);
  expect(calls.picks[0]).toHaveLength(1);
});

test('Mines bounds the safe-pick target after a mine-count change and auto cashes out the final safe tile', async ({
  page,
}) => {
  const calls = await mockMines(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('tab', { name: 'Auto Bet', exact: true }).click();
  await page.getByRole('button', { name: /^Auto Bet settings/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Auto Bet configuration' });
  await dialog.getByRole('spinbutton', { name: 'Cash-out picks' }).fill('10');
  await dialog.getByRole('combobox', { name: 'Mines', exact: true }).selectOption('24');
  await expect(dialog.getByRole('spinbutton', { name: 'Cash-out picks' })).toHaveValue('1');
  await expect(dialog.getByRole('spinbutton', { name: 'Cash-out picks' })).toHaveAttribute(
    'max',
    '1',
  );
  await dialog.getByRole('spinbutton', { name: 'Rounds', exact: true }).fill('1');
  await dialog.getByRole('switch', { name: 'Use custom path' }).click();
  await dialog.getByRole('button', { name: 'Select tile 1', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Done', exact: true })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Select tile 25', exact: true }).click();
  await dialog.getByRole('button', { name: 'Done', exact: true }).click();
  await page.getByRole('button', { name: 'Start Auto Bet', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Auto Bet complete.', { timeout: 10000 });
  expect(calls.picks).toEqual([[24]]);
  expect(calls.cashouts).toBe(0);
  await expect(page.getByRole('region', { name: 'Cashout win' })).toContainText('$24.00');
});
