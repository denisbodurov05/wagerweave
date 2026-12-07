import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('**/rpc/healthz', (route) =>
    route.fulfill({ json: { ok: true, mode: 'sandbox', demo: true } }),
  );
});

for (const [game, title] of [
  ['blackjack', 'Blackjack'],
  ['hilo', 'HiLo'],
] as const) {
  test(`uses the ${title} title in a standalone demo`, async ({ page }) => {
    await page.goto(`/?game=${game}&demo=1`);
    await expect(page).toHaveTitle(`${title} | Wagerweave Demo`);
  });
}

test('uses the selected title for a Tumble skin', async ({ page }) => {
  await page.goto('/?game=tumble&skin=blossom-bounty&demo=1');
  await expect(page).toHaveTitle('Blossom Bounty | Wagerweave Demo');
});
