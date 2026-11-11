import { expect, test, type Page } from '@playwright/test';
import { create, fromBinary, toBinary } from '@bufbuild/protobuf';
import {
  GetRoundResponseSchema,
  MoveRequestSchema,
  MoveResponseSchema,
  SnapshotSchema,
  SpireRisk,
  StartRequestSchema,
  StartResponseSchema,
  Status,
  Variant,
  type Snapshot,
} from '@wagerweave/contracts/mines';

function envelope(payload: Uint8Array, flag = 0) {
  const header = Buffer.alloc(5);
  header[0] = flag;
  header.writeUInt32BE(payload.length, 1);
  return Buffer.concat([header, payload]);
}

test('cashout celebration spins coins in the payout area and winning tile, then settles', async ({
  page,
}) => {
  await mockSpire(page);
  await page.getByRole('button', { name: 'Bet', exact: true }).click();
  await page.getByRole('button', { name: 'Floor 1, path 1', exact: true }).click();
  await page.getByRole('button', { name: 'Cashout', exact: true }).click();
  const win = page.getByRole('region', { name: 'Cashout win' });
  await expect(win).toContainText('$1.44');
  await expect(page.locator('.spire-tile[data-win] .spire-coin')).toHaveCount(1);
  await expect(page.locator('.spire-coin')).toHaveCount(2);
  await expect(page.getByLabel('Climb payouts')).toHaveCount(0);
  const style = await win.locator('.spire-coin-spin').evaluate((el) => ({
    name: getComputedStyle(el).animationName,
    iterations: getComputedStyle(el).animationIterationCount,
    duration: getComputedStyle(el).animationDuration,
    easing: getComputedStyle(el).animationTimingFunction,
    frames: (el.getAnimations()[0].effect as KeyframeEffect)
      .getKeyframes()
      .map((frame) => frame.transform),
  }));
  expect(style).toMatchObject({
    name: 'spire-coin-spin',
    iterations: '1',
    duration: '0.72s',
    easing: 'linear',
  });
  expect(style.frames).toHaveLength(2);
  expect(style.frames[0]).toContain('rotateY(0deg)');
  expect(style.frames.at(-1)).toContain('rotateY(720deg)');
  expect(style.frames.every((frame) => typeof frame === 'string' && !frame.includes('scale'))).toBe(
    true,
  );
  await expect(page.locator('.spire-coin-sparkles')).toHaveCount(2);
  await page.locator('.spire-coin').evaluateAll((coins) =>
    coins.forEach((coin) =>
      coin.getAnimations({ subtree: true }).forEach((animation) => {
        animation.pause();
        animation.currentTime = 200;
      }),
    ),
  );
  const sparkle = win.locator('.spire-coin-sparkles').first();
  expect(await sparkle.evaluate((el) => Number(getComputedStyle(el).opacity))).toBeGreaterThan(0.5);
  expect(await sparkle.evaluate((el) => getComputedStyle(el).fill)).toBe('rgb(255, 230, 154)');
  await page.screenshot({ path: test.info().outputPath('coin-sparkles.png') });
  await page
    .locator('.spire-coin')
    .evaluateAll((coins) =>
      coins.forEach((coin) =>
        coin.getAnimations({ subtree: true }).forEach((animation) => animation.play()),
      ),
    );
  await expect
    .poll(() =>
      win
        .locator('.spire-coin-spin')
        .evaluate((el) =>
          el.getAnimations().every((animation) => animation.playState === 'finished'),
        ),
    )
    .toBe(true);
  await expect
    .poll(() =>
      page
        .locator('.spire-coin-sparkles')
        .evaluateAll((sparkles) =>
          sparkles.every((sparkle) => getComputedStyle(sparkle).opacity === '0'),
        ),
    )
    .toBe(true);
  await page.screenshot({ path: test.info().outputPath('early-cashout.png') });
  for (const [width, height] of [
    [390, 844],
    [320, 704],
    [568, 320],
  ]) {
    await page.setViewportSize({ width, height });
    const fit = await page.locator('.spire-game').evaluate((root) => ({
      overflow: [
        root.scrollWidth - root.clientWidth,
        root.scrollHeight - root.clientHeight,
        root.querySelector('.mines-panel')!.scrollHeight -
          root.querySelector('.mines-panel')!.clientHeight,
      ],
      winBottom: root.querySelector('.spire-cashout')!.getBoundingClientRect().bottom,
      walletBottom: root.querySelector('.spire-wallet')!.getBoundingClientRect().bottom,
    }));
    expect(fit.overflow, `${width}×${height}: ${JSON.stringify(fit)}`).toEqual([0, 0, 0]);
    expect(Math.max(fit.winBottom, fit.walletBottom)).toBeLessThanOrEqual(height + 1);
  }
});

test('cashout celebration replaces the eighth-floor arrow and credits the automatic summit win', async ({
  page,
}) => {
  const calls = await mockSpire(page);
  await page.getByRole('button', { name: 'Bet', exact: true }).click();
  for (let floor = 1; floor <= 8; floor++)
    await page.getByRole('button', { name: `Floor ${floor}, path 1`, exact: true }).click();
  const win = page.getByRole('region', { name: 'Cashout win' });
  await expect(win).toContainText('Tower cleared');
  await expect(win).toContainText('$24.60');
  const summit = page.locator('.spire-floor[data-floor="8"]');
  await expect(summit.locator('.spire-coin[data-summit]')).toHaveCount(1);
  await expect(summit.locator('.spire-arrow')).toHaveCount(0);
  await expect(page.locator('.spire-arrow')).toHaveCount(7);
  await expect(page.getByTestId('mines-balance')).toHaveText('$10,023.60');
  expect(calls).toMatchObject({ starts: 1, tiles: 8, cashouts: 0 });
  const ids = await page
    .locator('.spire-coin linearGradient')
    .evaluateAll((gradients) => gradients.map((gradient) => gradient.id));
  expect(new Set(ids).size).toBe(2);
  await expect
    .poll(() =>
      win
        .locator('.spire-coin-spin')
        .evaluate((el) =>
          el.getAnimations().every((animation) => animation.playState === 'finished'),
        ),
    )
    .toBe(true);
  await page.screenshot({ path: test.info().outputPath('summit-cashout.png') });
});

test('cashout celebration waits for recovery after a lost cashout response', async ({ page }) => {
  const calls = await mockSpire(page, 'lost-cashout-response');
  await page.getByRole('button', { name: 'Bet', exact: true }).click();
  await page.getByRole('button', { name: 'Floor 1, path 1', exact: true }).click();
  await page.getByRole('button', { name: 'Cashout', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Check round', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Cashout win' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Check round', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Cashout win' })).toContainText('$1.44');
  await expect(page.getByTestId('mines-balance')).toHaveText('$10,000.44');
  expect(calls.cashouts).toBe(1);
});

test('cashout celebration shows static coins when reduced motion is enabled', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockSpire(page);
  await page.getByRole('button', { name: 'Bet', exact: true }).click();
  await page.getByRole('button', { name: 'Floor 1, path 1', exact: true }).click();
  await page.getByRole('button', { name: 'Cashout', exact: true }).click();
  const win = page.getByRole('region', { name: 'Cashout win' });
  await expect(win).toBeVisible();
  const names = await page
    .locator('.spire-coin-spin')
    .evaluateAll((coins) => coins.map((coin) => getComputedStyle(coin).animationName));
  expect(names).toEqual(['none', 'none']);
});

async function mockSpire(
  page: Page,
  mode: 'safe' | 'bust' | 'lost-response' | 'lost-cashout-response' = 'safe',
) {
  let round: Snapshot | undefined;
  let lost = false;
  const calls = {
    starts: 0,
    tiles: 0,
    cashouts: 0,
    bets: [] as number[],
    picks: [] as number[],
    startsAt: [] as number[],
    winsAt: [] as number[],
  };
  await page.route('**/rpc/spire/mines.v1.MinesService/*', async (route) => {
    const method = route.request().url().split('/').at(-1);
    const body = route.request().postDataBuffer()!.subarray(5);
    let payload: Uint8Array;
    if (method === 'Start') {
      expect(round?.status).not.toBe(Status.ACTIVE);
      const request = fromBinary(StartRequestSchema, body);
      calls.starts++;
      calls.startsAt.push(Date.now());
      calls.bets.push(Number(request.betMinor));
      round = create(SnapshotSchema, {
        roundId: request.requestId,
        version: 1,
        betMinor: request.betMinor,
        mineCount: 1,
        variant: Variant.SPIRE,
        spireRisk: request.spireRisk ?? SpireRisk.MEDIUM,
        status: Status.ACTIVE,
        nextPayoutMinor: (request.betMinor * 144n) / 100n,
      });
      payload = toBinary(StartResponseSchema, create(StartResponseSchema, { round }));
    } else if (method === 'Move') {
      const request = fromBinary(MoveRequestSchema, body);
      expect(request.roundId).toBe(round?.roundId);
      expect(request.version).toBe(round?.version);
      expect(round?.status).toBe(Status.ACTIVE);
      round!.version++;
      if (request.action.case === 'tile') {
        const columns =
          round!.spireRisk === SpireRisk.LOW ? 4 : round!.spireRisk === SpireRisk.HIGH ? 2 : 3;
        const safe = columns - 1;
        expect(Math.floor(request.action.value / columns)).toBe(round!.picks.length);
        round!.picks.push(request.action.value);
        calls.tiles++;
        calls.picks.push(request.action.value);
        round!.payoutMinor =
          (round!.betMinor * 96n * BigInt(columns) ** BigInt(round!.picks.length)) /
          (100n * BigInt(safe) ** BigInt(round!.picks.length));
        round!.nextPayoutMinor =
          (round!.betMinor * 96n * BigInt(columns) ** BigInt(round!.picks.length + 1)) /
          (100n * BigInt(safe) ** BigInt(round!.picks.length + 1));
        if (mode === 'bust') {
          round!.status = Status.BUST;
          round!.mineTiles = [request.action.value];
          round!.payoutMinor = 0n;
        } else if (round!.picks.length === 8) {
          round!.status = Status.CASHED_OUT;
          round!.nextPayoutMinor = 0n;
        }
        if (mode === 'lost-response' && !lost) {
          lost = true;
          await route.fulfill({ status: 503, body: 'Response lost after move was applied.' });
          return;
        }
      } else {
        calls.cashouts++;
        calls.winsAt.push(Date.now());
        round!.status = Status.CASHED_OUT;
        if (mode === 'lost-cashout-response' && !lost) {
          lost = true;
          await route.fulfill({ status: 503, body: 'Response lost after cashout was applied.' });
          return;
        }
      }
      payload = toBinary(MoveResponseSchema, create(MoveResponseSchema, { round }));
    } else {
      payload = toBinary(GetRoundResponseSchema, create(GetRoundResponseSchema, { round }));
    }
    await route.fulfill({
      headers: { 'content-type': 'application/grpc-web+proto' },
      body: Buffer.concat([envelope(payload), envelope(Buffer.from('grpc-status: 0\r\n'), 128)]),
    });
  });
  await page.goto('/?game=spire');
  return calls;
}

async function configureAuto(
  page: Page,
  limits: {
    rounds?: string;
    floor?: string;
    loss?: string;
    profit?: string;
    winIncrease?: string;
    lossIncrease?: string;
    path?: number[];
  } = {},
) {
  await page.getByRole('tab', { name: 'Auto Bet' }).click();
  await page.getByRole('button', { name: /^Auto Bet settings/ }).click();
  const panel = page.getByRole('dialog', { name: 'Auto Bet configuration' });
  await panel.getByRole('spinbutton', { name: 'Climbs', exact: true }).fill(limits.rounds ?? '3');
  await panel.getByRole('spinbutton', { name: 'Cash-out floor' }).fill(limits.floor ?? '2');
  if (limits.loss)
    await panel.getByRole('spinbutton', { name: 'Stop on loss ($)' }).fill(limits.loss);
  if (limits.profit)
    await panel.getByRole('spinbutton', { name: 'Stop on profit ($)' }).fill(limits.profit);
  for (const [label, percent] of [
    ['On win', limits.winIncrease],
    ['On loss', limits.lossIncrease],
  ]) {
    if (percent !== undefined) {
      await panel
        .getByRole('group', { name: label, exact: true })
        .getByRole('button', { name: 'Increase by' })
        .click();
      await panel.getByRole('spinbutton', { name: `${label} increase (%)` }).fill(percent);
    }
  }
  if (limits.path) {
    await panel.getByRole('switch', { name: 'Use custom path' }).click();
    for (const [row, column] of limits.path.entries()) {
      await panel
        .getByRole('button', { name: `Floor ${row + 1}, path ${column + 1}`, exact: true })
        .click();
    }
  }
  await panel.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

test('keeps the logo, modal configuration, wallet and responsive tools usable across screen sizes', async ({
  page,
}) => {
  await page.goto('/?game=spire');
  await expect(page.getByText('Wagerweave Originals')).toHaveCount(0);
  await expect(page.locator('.spire-floor-payout, .spire-multipliers')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Speed:/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Bet', exact: true }).locator('svg')).toHaveCount(
    0,
  );
  await expect(page.getByLabel('Climb payouts')).toBeHidden();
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
    for (const tab of ['Manual', 'Auto Bet']) {
      await page.getByRole('tab', { name: tab, exact: true }).click();
      const fit = await page.locator('.spire-game').evaluate((root) => {
        const panel = root.querySelector('.spire-panel')!.getBoundingClientRect();
        const logo = root.querySelector('.spire-logo')!.getBoundingClientRect();
        const tools = root.querySelector('.mines-menu-tools')!.getBoundingClientRect();
        const wallet = root.querySelector('.spire-wallet')!.getBoundingClientRect();
        const board = root.querySelector('.mines-board')!.getBoundingClientRect();
        const mobile = window.matchMedia('(max-width: 820px)').matches;
        const buttons = [...root.querySelectorAll('.mines-menu-tools button')];
        return {
          overflow: [root.scrollWidth - root.clientWidth, root.scrollHeight - root.clientHeight],
          top: logo.top,
          logoAboveBoard: !mobile || logo.bottom <= board.top,
          toolsAligned: mobile
            ? tools.top >= panel.bottom &&
              buttons.every(
                (button) => Math.abs(button.getBoundingClientRect().top - tools.top) < 1,
              )
            : tools.left >= panel.right && Math.abs(tools.top - panel.top) < 1,
          walletPositioned: mobile
            ? wallet.bottom <= panel.top &&
              (!window.matchMedia('(orientation: portrait)').matches || wallet.top >= board.bottom)
            : wallet.top >= panel.bottom,
          bottom: Math.max(wallet.bottom, tools.bottom),
        };
      });
      expect(fit.overflow, `${width}×${height}, ${tab}`).toEqual([0, 0]);
      expect(fit.top).toBeGreaterThanOrEqual(0);
      expect(fit.logoAboveBoard && fit.toolsAligned && fit.walletPositioned).toBe(true);
      expect(fit.bottom).toBeLessThanOrEqual(height + 1);
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator('.spire-auto-fields legend, .spire-auto-fields p')).toHaveCount(0);
  await page.getByRole('button', { name: 'Rules', exact: true }).click();
  const rules = page.getByRole('dialog', { name: 'Moon Spire rules' });
  await expect(rules).toContainText('Auto Bet picks a random path');
  await rules.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('tab', { name: 'Manual', exact: true }).click();
  const low = page.getByRole('button', { name: 'Low', exact: true });
  expect(
    await low.evaluate((button) => {
      const icon = button.querySelector('svg')!.getBoundingClientRect();
      const text = document.createRange();
      text.selectNode(button.lastChild!);
      return text.getBoundingClientRect().left >= icon.right;
    }),
  ).toBe(true);
  await page.goto('/?game=mines');
  await expect(page.getByRole('group', { name: 'Game options' }).getByRole('button')).toHaveCount(
    4,
  );
  const tools = await page.locator('.mines-menu-tools').boundingBox();
  const panel = await page.getByRole('complementary', { name: 'Bet controls' }).boundingBox();
  expect(tools!.x).toBeGreaterThanOrEqual(panel!.x + panel!.width);
});

test('auto bets serial tracked climbs and cashes out at the selected floor', async ({ page }) => {
  const calls = await mockSpire(page);
  await configureAuto(page);
  await page.getByRole('button', { name: 'Start Auto Bet' }).click();
  await expect(page.getByRole('status')).toContainText('Auto Bet complete.', { timeout: 20_000 });
  expect(calls).toMatchObject({ starts: 3, tiles: 6, cashouts: 3 });
  expect(calls.startsAt[1] - calls.winsAt[0]).toBeGreaterThanOrEqual(720);
  expect(calls.startsAt[2] - calls.winsAt[1]).toBeGreaterThanOrEqual(720);
  await expect(page.getByTestId('mines-balance')).toHaveText('$10,003.48');
  await page.getByRole('button', { name: 'History', exact: true }).click();
  await expect(page.getByLabel('Played rounds').locator('li')).toHaveCount(3);
});

test('stops on profit without another wager', async ({ page }) => {
  const calls = await mockSpire(page);
  await configureAuto(page, { rounds: '10', profit: '1.00' });
  await page.getByRole('button', { name: 'Start Auto Bet' }).click();
  await expect(page.getByRole('status')).toHaveText('Stop on profit reached.');
  expect(calls.starts).toBe(1);
});

test('plays the loss sequence in the tile and payout area, then stops on loss', async ({
  page,
}) => {
  const calls = await mockSpire(page, 'bust');
  await configureAuto(page, { rounds: '10', loss: '1.00' });
  await page.getByRole('button', { name: 'Start Auto Bet' }).click();
  await expect(page.getByRole('img', { name: 'Round lost' })).toBeVisible();
  await expect(page.locator('.spire-tile .mines-tile-bomb')).toHaveCount(1);
  await expect(page.locator('.spire-loss .mines-tile-bomb')).toHaveCount(1);
  const timing = await page.locator('.mines-tile-skull').evaluateAll((skulls) =>
    skulls.map((skull) => {
      const style = getComputedStyle(skull);
      return [style.animationName, style.animationDuration, style.animationDelay];
    }),
  );
  expect(timing).toHaveLength(2);
  expect(timing[0]).toEqual(timing[1]);
  expect(timing[0][0]).toBe('mines-skull-pop');
  await expect(page.getByLabel('Climb payouts')).toHaveCount(0);
  await expect(page.getByRole('status')).toHaveText('Stop on loss reached.');
  expect(calls.starts).toBe(1);
});

test('a bomb preserves the mobile tower dimensions without menu scrolling', async ({ page }) => {
  for (const [width, height] of [
    [390, 844],
    [390, 700],
    [568, 320],
  ]) {
    await page.setViewportSize({ width, height });
    await mockSpire(page, 'bust');
    await page.getByRole('button', { name: 'Bet', exact: true }).click();
    await expect(page.locator('.spire-floor[data-current]')).toHaveCount(1);
    const before = await page.locator('.spire-tower').boundingBox();
    await page.getByRole('button', { name: 'Floor 1, path 1', exact: true }).click();
    await expect(page.getByRole('img', { name: 'Round lost' })).toBeVisible();
    const after = await page.locator('.spire-tower').boundingBox();
    expect(
      Math.abs(after!.height - before!.height),
      `${width}×${height}, tower height`,
    ).toBeLessThanOrEqual(1);
    expect(
      Math.abs(after!.y - before!.y),
      `${width}×${height}, tower position`,
    ).toBeLessThanOrEqual(1);
    expect(
      await page
        .locator('.mines-panel')
        .evaluate((panel) => panel.scrollHeight - panel.clientHeight),
      `${width}×${height}, bomb`,
    ).toBe(0);
  }
});

test('mobile active floors stay clear of the logo, wallet and menu', async ({ page }) => {
  await mockSpire(page);
  await page.getByRole('button', { name: 'Bet', exact: true }).click();
  await expect(page.locator('.spire-floor[data-current]')).toHaveCount(1);
  for (const [width, height] of [
    [390, 844],
    [390, 700],
    [375, 667],
    [360, 640],
    [320, 704],
    [568, 320],
  ]) {
    await page.setViewportSize({ width, height });
    const fit = await page.locator('.spire-game').evaluate((root) => {
      const board = root.querySelector('.spire-tower-wrap')!.getBoundingClientRect();
      const header = root.querySelector('.mines-header')!.getBoundingClientRect();
      const wallet = root.querySelector('.spire-wallet')!.getBoundingClientRect();
      const menu = root.querySelector('.mines-panel')!.getBoundingClientRect();
      const moon = root.querySelector('.spire-moon')!.getBoundingClientRect();
      const tower = root.querySelector('.spire-tower')!.getBoundingClientRect();
      const tile = root.querySelector('.spire-floor[data-current] button')!;
      const rect = tile.getBoundingClientRect();
      const portrait = window.matchMedia('(orientation: portrait)').matches;
      return {
        overflow: [root.scrollWidth - root.clientWidth, root.scrollHeight - root.clientHeight],
        separated:
          !portrait ||
          (board.top >= header.bottom + 8 &&
            wallet.top >= board.bottom + 8 &&
            menu.top >= wallet.bottom + 8),
        tileHeight: rect.height,
        tappable:
          document
            .elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
            ?.closest('button') === tile,
        moonVisible: tower.top > moon.top + 8 && tower.top < moon.bottom,
      };
    });
    expect(fit.overflow, `${width}×${height}: ${JSON.stringify(fit)}`).toEqual([0, 0]);
    expect(
      fit.separated && fit.tappable && fit.moonVisible,
      `${width}×${height}: ${JSON.stringify(fit)}`,
    ).toBe(true);
    if (width === 390 && height === 844) {
      expect(fit.tileHeight).toBeGreaterThanOrEqual(32);
      await page.screenshot({ path: test.info().outputPath('spire-active-mobile.png') });
    }
  }
});

test('animates payout increases and shows a plain Cashout button', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-01T12:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T12:00:00Z'));
  await mockSpire(page);
  await page.getByRole('button', { name: 'Bet', exact: true }).click();
  await page.getByRole('button', { name: 'Floor 1, path 1', exact: true }).click();
  const current = page.locator('.spire-payouts > div').first();
  await expect(current.locator('dd')).toHaveAttribute('aria-label', '1.44 times, $1.44');
  await page.clock.runFor(165);
  const amount = Number((await current.locator('strong').innerText()).replace(/[$,]/g, ''));
  expect(amount).toBeGreaterThan(0);
  expect(amount).toBeLessThan(1.44);
  await page.clock.runFor(250);
  await expect(current.locator('strong')).toHaveText('$1.44');
  await expect(page.getByRole('button', { name: 'Cashout', exact: true })).toBeEnabled();
});

test('finishes the active climb when stopped and places no further bet', async ({ page }) => {
  const calls = await mockSpire(page);
  await configureAuto(page, { rounds: '10' });
  await page.getByRole('button', { name: 'Start Auto Bet' }).click();
  await expect(page.locator('.spire-arrow')).toHaveCount(1);
  await page.getByRole('button', { name: 'Stop after this climb' }).click();
  await expect(page.getByRole('status')).toHaveText('Auto Bet stopped.');
  expect(calls).toMatchObject({ starts: 1, tiles: 2, cashouts: 1 });
});

test('stops on an uncertain move and recovers without resuming auto bets', async ({ page }) => {
  const calls = await mockSpire(page, 'lost-response');
  await configureAuto(page);
  await page.getByRole('button', { name: 'Start Auto Bet' }).click();
  await expect(page.getByRole('status')).toContainText('Resolve the round');
  await page.getByRole('button', { name: 'Check round', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Cashout', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Cashout', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Start Auto Bet' })).toBeEnabled();
  expect(calls).toMatchObject({ starts: 1, tiles: 1, cashouts: 1 });
});

test('repeats the selected custom path and resets it when risk changes', async ({ page }) => {
  const calls = await mockSpire(page);
  await configureAuto(page, { rounds: '2', floor: '2', path: [2, 1] });
  await page.getByRole('button', { name: 'Start Auto Bet' }).click();
  await expect(page.getByRole('status')).toHaveText('Auto Bet complete.');
  expect(calls.picks).toEqual([2, 4, 2, 4]);
  await page.getByRole('button', { name: /^Auto Bet settings/ }).click();
  const modal = page.getByRole('dialog', { name: 'Auto Bet configuration' });
  await expect(modal.getByRole('switch', { name: 'Use custom path' })).toBeChecked();
  await modal.getByRole('button', { name: 'High', exact: true }).click();
  await expect(modal.getByRole('switch', { name: 'Use custom path' })).not.toBeChecked();
});

for (const outcome of ['win', 'loss'] as const) {
  test(`applies the configured percentage after each ${outcome}`, async ({ page }) => {
    const calls = await mockSpire(page, outcome === 'win' ? 'safe' : 'bust');
    await configureAuto(page, {
      rounds: '3',
      floor: '1',
      ...(outcome === 'win' ? { winIncrease: '100' } : { lossIncrease: '100' }),
    });
    await page.getByRole('button', { name: 'Start Auto Bet' }).click();
    await expect(page.getByRole('status')).toHaveText('Auto Bet complete.');
    expect(calls.bets).toEqual([100, 200, 400]);
  });
}

test('stops before a percentage adjustment exceeds the maximum bet', async ({ page }) => {
  const calls = await mockSpire(page, 'bust');
  await configureAuto(page, { rounds: '10', lossIncrease: '1000' });
  await page.getByRole('button', { name: 'Start Auto Bet' }).click();
  await expect(page.getByRole('status')).toContainText('next bet exceeds $10.00');
  expect(calls.bets).toEqual([100]);
});

test('checks the increased bet against credits before placing it', async ({ page }) => {
  await page.addInitScript(() =>
    sessionStorage.setItem('wagerweave.spire.demo', JSON.stringify({ balance: 150 })),
  );
  const calls = await mockSpire(page);
  await configureAuto(page, { rounds: '10', floor: '1', winIncrease: '100' });
  await page.getByRole('button', { name: 'Start Auto Bet' }).click();
  await expect(page.getByRole('status')).toContainText('Not enough credits');
  expect(calls.bets).toEqual([100]);
  await expect(page.getByTestId('mines-balance')).toHaveText('$1.94');
});
