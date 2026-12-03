import { expect, test } from '@playwright/test';

// Keep these tests about the public website. Engine and wallet flows have their own suites.
test.beforeEach(async ({ page }) => {
  await page.route('http://127.0.0.1:5174/**', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<html><body style="background:#111914;color:white">Demo client connected</body></html>',
    }),
  );
});

test('visitors can browse artwork, filter games, and contact the studio', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Our games' })).toBeVisible();
  await expect(page.locator('iframe')).toHaveCount(0);

  const hero = page.getByRole('region', { name: 'Featured games' });
  await expect(hero.locator('.banner-image')).toHaveAttribute('src', /blossom-bounty\.webp$/);
  await expect(hero.getByRole('link', { name: 'Play Blossom Bounty demo' })).toHaveAttribute(
    'href',
    '/games/tumble?play=1#demo',
  );
  await hero.getByRole('button', { name: 'Next featured game' }).click();
  await expect(hero.getByRole('link', { name: 'Play Plinko demo' })).toBeVisible();
  await hero.getByRole('button', { name: 'Moon Spire' }).click();
  await expect(hero.getByRole('link', { name: 'Play Moon Spire demo' })).toBeVisible();
  await hero.getByRole('button', { name: 'Next featured game' }).click();
  await expect(hero.getByRole('button', { name: 'Blossom Bounty' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  const games = page.locator('.game-card');
  await expect(games).toHaveCount(4);
  for (const card of await games.all()) {
    await card.scrollIntoViewIfNeeded();
    await expect
      .poll(() =>
        card.locator('.banner-image').evaluate((image) => (image as HTMLImageElement).naturalWidth),
      )
      .toBeGreaterThan(0);
  }
  for (const selector of ['.tumble-game-logo', '.spire-game-logo']) {
    await expect
      .poll(() =>
        page
          .locator(`.game-card ${selector}`)
          .evaluate((image) => (image as HTMLImageElement).naturalWidth),
      )
      .toBeGreaterThan(0);
  }

  await page.getByRole('button', { name: 'Slots', exact: true }).click();
  await expect(games).toHaveCount(1);
  await expect(games.getByRole('heading')).toHaveText('Tumble');
  await page.getByRole('button', { name: 'Arcade', exact: true }).click();
  await expect(games).toHaveCount(3);
  await expect(games.getByRole('heading', { name: 'Tumble' })).toHaveCount(0);
  await page.getByRole('button', { name: 'All games', exact: true }).click();
  await expect(games).toHaveCount(4);

  await expect(page.getByRole('link', { name: 'Talk to the studio' })).toHaveAttribute(
    'href',
    'mailto:contact@wagerweave.com',
  );
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'For operators' })
    .click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('character.');
});

test('a catalogue Play demo link opens the selected game immediately', async ({ page }) => {
  await page.goto('/games');
  await page.getByRole('link', { name: 'Play Casino Mines demo' }).click();
  await expect(page).toHaveURL(/\/games\/mines\?play=1#demo$/);
  await expect(page.locator('iframe')).toHaveAttribute('src', /game=mines/);
  await expect(page.frameLocator('iframe').getByText('Demo client connected')).toBeVisible();
  await page.getByRole('button', { name: 'Close demo' }).click();
  await expect(page.locator('iframe')).toHaveCount(0);
});

for (const [id, name] of [
  ['tumble', 'Tumble'],
  ['plinko', 'Plinko'],
  ['mines', 'Casino Mines'],
  ['spire', 'Moon Spire'],
]) {
  test(`${name} mounts the correct demo on demand and can close it`, async ({ page }) => {
    await page.goto(`/games/${id}`);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(name!);
    await expect(page.locator('iframe')).toHaveCount(0);
    await page.getByRole('button', { name: 'Play demo', exact: true }).click();
    const frame = page.locator('iframe');
    await expect(frame).toBeVisible();
    const url = new URL((await frame.getAttribute('src'))!);
    expect(url.searchParams.get('game')).toBe(id);
    expect(url.searchParams.get('skin')).toBe(id === 'tumble' ? 'blossom-bounty' : null);
    await expect(page.frameLocator('iframe').getByText('Demo client connected')).toBeVisible();
    await page.getByRole('button', { name: 'Close demo' }).click();
    await expect(frame).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Play demo', exact: true })).toBeVisible();
  });
}

test('season selection reloads the demo and fullscreen retains exit controls', async ({ page }) => {
  await page.goto('/games/tumble');
  await page.getByRole('button', { name: 'Frosted Feast' }).click();
  await page.getByRole('button', { name: 'Play demo', exact: true }).click();
  await expect(page.locator('iframe')).toHaveAttribute('src', /skin=frosted-feast/);
  await page.getByRole('button', { name: 'Blossom Bounty' }).click();
  await expect(page.locator('iframe')).toHaveAttribute('src', /skin=blossom-bounty/);
  await page.getByRole('button', { name: 'Enter fullscreen' }).click();
  await expect(page.getByRole('button', { name: 'Exit fullscreen' })).toBeVisible();
  await expect(page.locator('body')).toHaveCSS('overflow', 'hidden');
  const fullscreenBounds = await page.locator('.game-player').boundingBox();
  expect(fullscreenBounds?.width).toBe(page.viewportSize()?.width);
  await page.getByRole('button', { name: 'Exit fullscreen' }).click();
  await expect(page.getByRole('button', { name: 'Enter fullscreen' })).toBeVisible();
  await expect(page.locator('body')).not.toHaveCSS('overflow', 'hidden');
  // Mobile browsers without native fullscreen still get an escapable viewport player.
  await page.evaluate(() => {
    document.querySelector('.game-player')!.requestFullscreen = () =>
      Promise.reject(new Error('Not supported'));
  });
  await page.getByRole('button', { name: 'Enter fullscreen' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Enter fullscreen' })).toBeVisible();
});

test('mobile navigation, catalogue, and game player fit a narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 812 });

    const artwork = (await page.locator('.featured-games').boundingBox())!;
    const logo = (await page.locator('.featured-games .tumble-game-logo').boundingBox())!;
    expect(logo.x).toBeGreaterThan(artwork.x);
    expect(logo.x + logo.width).toBeLessThan(artwork.x + artwork.width);
    expect(logo.y + logo.height).toBeLessThan(artwork.y + artwork.height);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  }
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'Games', exact: true })
    .click();
  await expect(page.getByRole('button', { name: 'Open navigation' })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  for (const route of [
    '/games',
    '/games/tumble',
    '/games/plinko',
    '/games/mines',
    '/games/spire',
    '/operators',
  ]) {
    await page.goto(route);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  }
  await page.goto('/games/tumble');
  await page.getByRole('button', { name: 'Play demo', exact: true }).click();
  expect((await page.locator('iframe').boundingBox())?.height).toBeGreaterThan(600);
  await page.getByRole('button', { name: 'Enter fullscreen' }).click();
  await expect(page.getByRole('button', { name: 'Close demo' })).toBeVisible();
  await page.getByRole('button', { name: 'Close demo' }).click();
  await expect(page.getByRole('button', { name: 'Play demo', exact: true })).toBeVisible();
});
