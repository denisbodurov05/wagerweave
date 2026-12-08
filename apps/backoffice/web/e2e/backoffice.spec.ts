import { randomBytes, randomUUID } from 'node:crypto';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { origin, rgsPort, staffPassword, staffUsername } from './settings';

type Operator = { id: string; key: string; credential: string };
type Player = { reference: string; token: string };
type ShellRound = {
  summary: { id: string; status: string };
  shellCanPick?: boolean;
  shellPlayback?: { pickedCup: number; ballCups: number[]; payoutMinor?: string };
};

const offerKey = 'qa-shell';

async function signIn(page: Page) {
  await page.getByLabel('Username').fill(staffUsername);
  await page.getByLabel('Password').fill(staffPassword);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('navigation', { name: 'Backoffice' })).toBeVisible();
}

async function provision(page: Page, title: string): Promise<Operator> {
  const key = 'qa-' + title + '-' + randomBytes(5).toString('hex');
  const credential = randomBytes(32).toString('hex');
  const csrf = await page.request.get('/api/backoffice/csrf');
  await expect(csrf).toBeOK();
  const { headerName, token } = (await csrf.json()) as { headerName: string; token: string };
  const created = await page.request.post('/api/backoffice/operators', {
    headers: { [headerName]: token },
    data: { key, credential },
  });
  await expect(created).toBeOK();
  const { id } = (await created.json()) as { id: string };
  return { id, key, credential };
}

async function call(
  api: APIRequestContext,
  service: 'OperatorService' | 'PlayerService',
  method: string,
  data: object,
  token?: string,
) {
  return api.post(origin(rgsPort) + '/rgs.v1.' + service + '/' + method, {
    headers: {
      'Connect-Protocol-Version': '1',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    data,
  });
}

async function rpc<T>(
  api: APIRequestContext,
  service: 'OperatorService' | 'PlayerService',
  method: string,
  data: object,
  token?: string,
): Promise<T> {
  const response = await call(api, service, method, data, token);
  await expect(response, method).toBeOK();
  return (await response.json()) as T;
}

async function publish(api: APIRequestContext, operator: Operator) {
  await rpc(
    api,
    'OperatorService',
    'PublishOffer',
    {
      key: offerKey,
      title: 'Shell QA',
      game: 'shell',
      skin: 'shell',
      baseBetsMinor: ['100', '200'],
      modes: ['GAME_MODE_NORMAL'],
    },
    operator.credential,
  );
}

async function launch(
  api: APIRequestContext,
  operator: Operator,
  reference: string,
): Promise<Player> {
  const { launchToken } = await rpc<{ launchToken: string }>(
    api,
    'OperatorService',
    'Launch',
    { offerKey, playerReference: reference },
    operator.credential,
  );
  const { sessionToken } = await rpc<{ sessionToken: string }>(
    api,
    'PlayerService',
    'RedeemLaunch',
    { launchToken },
  );
  return { reference, token: sessionToken };
}

async function balance(api: APIRequestContext, player: Player) {
  const { session } = await rpc<{ session: { balanceMinor: string } }>(
    api,
    'PlayerService',
    'GetSession',
    {},
    player.token,
  );
  return BigInt(session.balanceMinor);
}

function wager(ballCount: 1 | 2) {
  return { requestId: randomUUID(), baseBetMinor: '100', shellBallCount: ballCount };
}

async function settle(api: APIRequestContext, player: Player, ballCount: 1 | 2) {
  const { round } = await rpc<{ round: ShellRound }>(
    api,
    'PlayerService',
    'Spin',
    wager(ballCount),
    player.token,
  );
  expect(round.shellCanPick).toBe(true);
  const picked = await rpc<{ round: ShellRound }>(
    api,
    'PlayerService',
    'MoveShell',
    { roundId: round.summary.id, cup: 1 },
    player.token,
  );
  expect(picked.round.summary.status).toBe('ROUND_STATUS_SETTLED');
  return picked.round;
}

function scoped(path: string, operator: Operator, player?: Player, game?: string) {
  const params = new URLSearchParams({ operator: operator.id });
  if (player) params.set('playerReference', player.reference);
  if (game) params.set('game', game);
  return path + '?' + params;
}

test('staff sign in and return to sign-in when their session expires', async ({ page }) => {
  await page.goto('/players');
  await page.getByLabel('Username').fill(staffUsername);
  await page.getByLabel('Password').fill('incorrect-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  const signInPanel = page.getByRole('region', { name: 'Staff sign-in' });
  await expect(signInPanel.getByRole('alert')).toHaveText(
    'Sign-in failed. Check your staff credentials.',
  );

  await signIn(page);
  await expect(page.getByRole('heading', { name: 'Players' })).toBeVisible();

  await page.context().clearCookies();
  await page.getByRole('link', { name: 'Operators', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Staff sign-in' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Backoffice' })).toHaveCount(0);

  await signIn(page);
  await expect(page.getByRole('heading', { name: 'Operators' })).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Staff sign-in' })).toBeVisible();
});

test('player search and record links preserve the operator and exact player reference', async ({
  page,
}) => {
  await page.goto('/');
  await signIn(page);
  const first = await provision(page, 'players-a');
  const second = await provision(page, 'players-b');
  await publish(page.request, first);
  await publish(page.request, second);
  const player = await launch(page.request, first, 'scope+player');
  await launch(page.request, second, 'other-player');

  await page.goto(scoped('/players', first));
  const search = page.getByRole('searchbox', { name: 'Player reference' });
  await search.fill('scope+');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  const row = page.getByRole('row').filter({ hasText: player.reference });
  await expect(row).toBeVisible();
  await expect(page.getByText('other-player', { exact: true })).toHaveCount(0);

  const transactions = row.getByRole('link', { name: 'Transactions for scope+player' });
  await expect(transactions).toHaveAttribute('href', scoped('/transactions', first, player));
  await transactions.click();
  await expect(page.getByRole('heading', { name: 'Transactions' })).toBeVisible();
  await expect(page.getByLabel('Player reference')).toHaveValue(player.reference);
  await expect(page.getByRole('combobox', { name: 'Operator' })).toHaveText(first.key);

  await page.goto(scoped('/players', first));
  await page.getByRole('combobox', { name: 'Operator' }).click();
  await page.getByRole('option', { name: second.key, exact: true }).click();
  await expect(page.getByText('other-player', { exact: true })).toBeVisible();
  await expect(page.getByText(player.reference, { exact: true })).toHaveCount(0);
});

test('publishes a Shell offer and stops new launches when staff disables it', async ({ page }) => {
  await page.goto('/');
  await signIn(page);
  const operator = await provision(page, 'offers');
  await page.goto(scoped('/offers', operator, undefined, 'shell'));
  await page.getByRole('button', { name: 'Publish offer' }).click();
  const dialog = page.getByRole('dialog', { name: 'Publish offer' });
  await dialog.getByLabel('Offer key').fill(offerKey);
  await dialog.getByLabel('Title').fill('Shell release QA');
  await dialog.getByLabel('Stakes in USD').fill('1.00 2.00');
  await dialog.getByRole('button', { name: 'Publish offer' }).click();
  await expect(page.getByText('Published qa-shell revision 1.')).toBeVisible();
  await page.getByRole('button', { name: 'Done' }).click();

  await launch(page.request, operator, 'enabled-player');
  await page.getByRole('button', { name: 'Disable Shell release QA' }).click();
  const confirmation = page.getByRole('dialog', { name: 'Disable offer?' });
  await confirmation.getByRole('button', { name: 'Disable offer', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Enable Shell release QA' })).toBeVisible();

  const disabled = await call(
    page.request,
    'OperatorService',
    'Launch',
    {
      offerKey,
      playerReference: 'disabled-player',
    },
    operator.credential,
  );
  expect(disabled.status()).toBe(404);
});

test('a promotion retry credits once and disabling a cap allows play to resume', async ({
  page,
}) => {
  await page.goto('/');
  await signIn(page);
  const operator = await provision(page, 'wallet');
  await publish(page.request, operator);
  const player = await launch(page.request, operator, 'wallet+player');
  const originalBalance = await balance(page.request, player);
  await page.goto(scoped('/promotions', operator, player, 'shell'));
  const form = page
    .locator('form')
    .filter({ has: page.getByRole('heading', { name: 'Grant sandbox credits' }) });
  await form.getByLabel('Promotion name').fill('QA launch credit');
  await form.getByLabel('Credit amount in USD').fill('1.25');

  let dropped = false;
  await page.route('**/api/backoffice/operators/' + operator.id + '/promotions', async (route) => {
    if (route.request().method() !== 'POST' || dropped) {
      await route.continue();
      return;
    }
    dropped = true;
    const committed = await route.fetch();
    await expect(committed).toBeOK();
    await route.abort();
  });
  const credit = form.getByRole('button', { name: 'Credit wallet' });
  await credit.click();
  await expect(form.getByRole('alert')).toBeVisible();
  expect(dropped).toBe(true);
  expect(await balance(page.request, player)).toBe(originalBalance + 125n);

  await credit.click();
  await expect(page.getByText('Credited USD 1.25 to wallet+player.')).toBeVisible();
  expect(await balance(page.request, player)).toBe(originalBalance + 125n);
  await expect(page.getByRole('row').filter({ hasText: 'QA launch credit' })).toHaveCount(1);

  await page.goto(scoped('/limits', operator, player, 'shell'));
  await page.getByLabel('Maximum wager in USD').fill('0.99');
  await page.getByLabel('Reason').fill('QA player cap');
  await page.getByRole('button', { name: 'Save limit' }).click();
  const rule = page.getByRole('row').filter({ hasText: 'QA player cap' });
  await expect(rule.getByRole('cell', { name: 'enabled', exact: true })).toBeVisible();

  const refused = await call(page.request, 'PlayerService', 'Spin', wager(1), player.token);
  expect((await refused.json()).code).toBe('failed_precondition');
  expect(await balance(page.request, player)).toBe(originalBalance + 125n);

  await rule.getByRole('button', { name: 'Edit limit' }).click();
  await page.getByRole('checkbox', { name: 'Enabled' }).uncheck();
  await page.getByRole('button', { name: 'Save limit' }).click();
  await expect(rule.getByRole('cell', { name: 'disabled', exact: true })).toBeVisible();
  await settle(page.request, player, 1);
});

test('replays a settled Shell round and reconciles the recorded wallet entries', async ({
  page,
}) => {
  await page.goto('/');
  await signIn(page);
  const operator = await provision(page, 'replay');
  await publish(page.request, operator);
  const player = await launch(page.request, operator, 'round+player');
  const starting = await balance(page.request, player);
  const round = await settle(page.request, player, 2);
  const { summary, shellPlayback } = round;
  if (!shellPlayback) throw new Error('Shell round did not include replay data');
  const payout = BigInt(shellPlayback.payoutMinor ?? 0);
  expect(await balance(page.request, player)).toBe(starting - 100n + payout);

  await page.goto(scoped('/rounds', operator, player, 'shell'));
  await page.getByRole('link', { name: 'Open round ' + summary.id }).click();
  const replay = page.getByRole('region', { name: 'Round replay' });
  const cups = replay.getByRole('listitem');
  await expect(cups.nth(1)).toHaveAttribute('data-picked', 'true');
  await replay.getByRole('button', { name: 'Replay round' }).click();
  await expect(replay.getByText(/Covered/)).toHaveCount(3);
  await replay.getByRole('button', { name: 'Reveal cups' }).click();
  for (let cup = 0; cup < 3; cup += 1) {
    await expect(cups.nth(cup)).toContainText(
      shellPlayback.ballCups.includes(cup) ? 'Ball' : 'Empty',
    );
  }

  const payoutText = 'USD ' + (Number(payout) / 100).toFixed(2);
  const details = page.locator('.detail-fields > div').filter({ hasText: /^Payout/ });
  await expect(details.locator('dd')).toHaveText(payoutText);
  const wallet = page.getByRole('region', { name: 'Wallet transactions' });
  const debit = wallet.getByRole('row').filter({ hasText: summary.id + ':debit' });
  const credit = wallet.getByRole('row').filter({ hasText: summary.id + ':credit' });
  await expect(debit).toContainText('−USD 1.00');
  await expect(credit).toHaveCount(payout ? 1 : 0);
  if (payout) await expect(credit).toContainText(payoutText);
});
