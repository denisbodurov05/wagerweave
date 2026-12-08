import { expect, test } from '@playwright/test';
import { origin, staffPassword, staffUsername } from '../../apps/backoffice/web/e2e/settings';
import { usd } from '../../apps/backoffice/web/src/lib/format';
import { playPlinkoSandboxRound } from '../e2e/support/plinko-sandbox';
import { backofficePort, clientUrl, lobbyUrl, operatorKey } from './settings';

test('recovers a Plinko wager and traces its replay and wallet entries in Backoffice', async ({
  page,
  context,
}) => {
  const { round, frame, credits, expectedBalance } = await playPlinkoSandboxRound(page, {
    clientUrl,
    lobbyUrl,
    operatorKey,
  });

  const staff = await context.newPage();
  await staff.goto(origin(backofficePort) + '/rounds');
  await staff.getByLabel('Username').fill(staffUsername);
  await staff.getByLabel('Password').fill(staffPassword);
  await staff.getByRole('button', { name: 'Sign in' }).click();
  await expect(staff.getByRole('navigation', { name: 'Backoffice' })).toBeVisible();
  await staff.getByRole('textbox', { name: 'Round ID' }).fill(round.id);
  await staff.getByRole('button', { name: 'Open round' }).click();
  await expect(staff.getByRole('heading', { name: 'Plinko', exact: true })).toBeVisible();
  const replay = staff.getByRole('button', { name: 'Play replay' });
  await replay.click();
  await expect(replay).toBeEnabled();

  await staff.getByRole('link', { name: 'View wallet transactions' }).click();
  await expect(staff.getByRole('heading', { name: 'Transactions' })).toBeVisible();
  await expect(staff.getByText(round.id, { exact: true })).toBeVisible();
  const journal = staff.getByRole('region', { name: 'Wallet transactions' });
  await expect(journal.locator('tbody tr')).toHaveCount(2);
  const debit = journal.getByRole('row').filter({ hasText: round.id + ':debit' });
  const credit = journal.getByRole('row').filter({ hasText: round.id + ':credit' });
  const stake = BigInt(round.wagerMinor);
  const payout = BigInt(round.payoutMinor);
  await expect(debit.getByText('applied', { exact: true })).toBeVisible();
  await expect(debit.getByRole('cell', { name: usd(-stake), exact: true })).toBeVisible();
  await expect(credit.getByText('applied', { exact: true })).toBeVisible();
  await expect(credit.getByRole('cell', { name: usd(payout), exact: true })).toBeVisible();
  await expect(
    credit.getByRole('cell', { name: usd(1_000_000n - stake + payout), exact: true }),
  ).toBeVisible();

  const operator = new URL(staff.url()).searchParams.get('operator');
  for (const roundId of ['invalid', '1-2-3-4-5']) {
    const invalid = await staff.request.get(
      origin(backofficePort) +
        `/api/backoffice/operators/${operator}/transactions?roundId=${roundId}`,
    );
    expect(invalid.status()).toBe(400);
  }

  await staff.getByRole('link', { name: 'Clear round filter' }).click();
  await expect(staff.getByRole('link', { name: 'Clear round filter' })).toHaveCount(0);
  await expect(journal.getByText('opening', { exact: true }).first()).toBeVisible();
  await frame.goto(frame.url());
  await expect(credits).toHaveText(expectedBalance);
});
