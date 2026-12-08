import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

const operatorKey = process.env.PLAYWRIGHT_SANDBOX_OPERATOR_KEY;
test.use({ trace: 'off', reducedMotion: 'reduce' });
test.skip(
  !operatorKey || !process.env.PLAYWRIGHT_BASE_URL,
  'Requires a disposable RGS sandbox with Shell and an operator credential',
);

test('recovers Shell across lost start and pick responses and restores both modes in history', async ({
  page,
}) => {
  const reference = `shell-${randomUUID()}`;
  const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
  async function operator(method: string, data: object) {
    const response = await page.request.post(`/rpc/rgs.v1.OperatorService/${method}`, {
      data,
      headers: {
        Authorization: `Bearer ${operatorKey}`,
        'Connect-Protocol-Version': '1',
      },
    });
    expect(response.ok()).toBe(true);
    return response.json();
  }
  async function loseResponse(method: string) {
    await page.route(
      `**/rgs.v1.PlayerService/${method}`,
      async (route) => {
        expect((await route.fetch()).ok()).toBe(true);
        await route.abort();
      },
      { times: 1 },
    );
  }

  await operator('PublishOffer', {
    key: reference,
    title: 'Shell QA',
    game: 'shell',
    skin: 'shell',
    baseBetsMinor: ['100', '200'],
    modes: ['GAME_MODE_NORMAL'],
  });
  const { launchToken } = (await operator('Launch', {
    offerKey: reference,
    playerReference: reference,
  })) as { launchToken: string };
  await page.goto(`/?game=tumble#launch=${encodeURIComponent(launchToken)}`);

  const game = page.getByRole('main', { name: 'Shell' });
  const table = game.getByRole('region', { name: 'Shell table' });
  const middle = table.getByRole('button', { name: 'Choose the middle cup' });
  const check = game.getByRole('button', { name: 'Check pending round' });
  const shuffle = game.getByRole('button', { name: 'Shuffle cups', exact: true });

  await expect(game).toHaveAttribute('data-sandbox', 'true');
  await expect(game.locator('.shell-account dd').first()).toHaveText('$10,000.00');
  await game.getByRole('button', { name: '2 balls', exact: true }).click();
  await game.getByRole('button', { name: 'Increase bet' }).click();
  await loseResponse('Spin');
  await shuffle.click();
  await expect(check).toBeEnabled();
  await page.reload();
  await check.click();
  await expect(middle).toBeEnabled();
  await expect(game.getByRole('button', { name: '2 balls', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(game.locator('.shell-bet-value output')).toHaveText('$2.00');

  await loseResponse('MoveShell');
  await middle.click();
  await expect(check).toBeEnabled();
  await page.reload();
  await check.click();
  await expect(table.getByRole('status')).toHaveText(/You found a ball|Empty cup/);

  await game.getByRole('button', { name: '1 ball', exact: true }).click();
  await game.getByRole('button', { name: 'Decrease bet' }).click();
  await shuffle.click();
  await expect(middle).toBeEnabled();
  await middle.click();
  await expect(table.getByRole('status')).toHaveText(/You found a ball|Empty cup/);
  const { rounds } = (await operator('ListOperatorRounds', { playerReference: reference })) as {
    rounds: {
      id: string;
      game: string;
      status: string;
      shellBallCount: number;
      wagerMinor: string;
      payoutMinor?: string;
    }[];
  };
  expect(rounds).toHaveLength(2);
  expect(rounds.map(({ shellBallCount }) => shellBallCount)).toEqual([1, 2]);

  let finalBalance = 1_000_000;
  for (const summary of rounds) {
    expect(summary.game).toBe('shell');
    expect(summary.status).toBe('ROUND_STATUS_SETTLED');
    const { round, walletEntries } = (await operator('GetOperatorRound', {
      roundId: summary.id,
    })) as {
      round: { shellPlayback: { pickedCup: number; ballCups: number[]; payoutMinor?: string } };
      walletEntries: { kind: string; reference: string }[];
    };
    const payout = Number(round.shellPlayback.payoutMinor ?? 0);
    const stake = Number(summary.wagerMinor);
    const balls = round.shellPlayback.ballCups;
    expect(round.shellPlayback.pickedCup).toBe(1);
    expect(balls).toHaveLength(summary.shellBallCount);
    expect(payout).toBe(balls.includes(1) ? (stake * (balls.length === 1 ? 288 : 144)) / 100 : 0);
    expect(walletEntries.map(({ kind }) => kind)).toEqual(
      payout > 0 ? ['debit', 'credit'] : ['debit'],
    );
    expect(walletEntries[0].reference).toBe(`${summary.id}:debit`);
    finalBalance += payout - stake;
  }
  await expect(game.locator('.shell-account dd').first()).toHaveText(
    currency.format(finalBalance / 100),
  );

  await page.reload();
  await game.getByRole('button', { name: 'Open round history' }).click();
  const history = game.getByRole('dialog', { name: 'Round history' });
  for (const summary of rounds) {
    const cups = history.getByRole('list', { name: `Cups in round ${summary.id.slice(0, 8)}` });
    await expect(cups.locator('[data-ball="true"]')).toHaveCount(summary.shellBallCount);
    await expect(cups.getByRole('listitem', { name: /middle cup, .*your pick/ })).toBeVisible();
  }
});
