import { expect, test } from '@playwright/test';

const slotTitles = [
  { skin: 'blossom-bounty', name: 'Blossom Bounty' },
  { skin: 'tropical-treats', name: 'Tropical Treats' },
  { skin: 'harvest-haven', name: 'Harvest Haven' },
  { skin: 'frosted-feast', name: 'Frosted Feast' },
];

// Keep these tests about the public website. Engine and wallet flows have their own suites.
test.beforeEach(async ({ page }) => {
  await page.route(
    (url) => url.searchParams.has('game'),
    (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: `<html><body style="background:#111914;color:white">Demo client connected<script>
          parent.postMessage('wagerweave:demo-mounted', '*');
        </script></body></html>`,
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
  await hero.getByRole('button', { name: 'Star Wheel' }).click();
  await expect(hero.getByRole('link', { name: 'Play Star Wheel demo' })).toBeVisible();
  const wheelLogo = hero.locator('.star-wheel-logo');
  await expect(wheelLogo).toBeVisible();
  await expect
    .poll(() => wheelLogo.evaluate((image) => (image as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0);
  await hero.getByRole('button', { name: 'Shell' }).click();
  await expect(hero.getByRole('link', { name: 'Play Shell demo' })).toBeVisible();
  await hero.getByRole('button', { name: 'Next featured game' }).click();
  await expect(hero.getByRole('button', { name: 'Blossom Bounty' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  const games = page.locator('.game-card');
  await expect(games).toHaveCount(8);
  const banners = games.locator('.banner-image');
  await expect(banners).toHaveCount(7);
  for (const banner of await banners.all()) {
    await banner.scrollIntoViewIfNeeded();
    await expect
      .poll(() => banner.evaluate((image) => (image as HTMLImageElement).naturalWidth))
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
  await expect(games.getByRole('heading')).toHaveText(slotTitles.map(({ name }) => name));
  await page.getByRole('button', { name: 'Arcade', exact: true }).click();
  await expect(games).toHaveCount(5);
  await expect(games.getByRole('heading', { name: 'Star Wheel' })).toBeVisible();
  await expect(games.getByRole('heading', { name: 'Tumble' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Table games', exact: true }).click();
  await expect(games.getByRole('heading')).toHaveText(['Blackjack', 'HiLo']);
  await expect(games.locator('.art-blackjack .banner-image')).toBeVisible();
  await expect(games.locator('.art-hilo .banner-image')).toBeVisible();
  await page.getByRole('button', { name: 'All games', exact: true }).click();
  await expect(games).toHaveCount(8);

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

test('each slot card opens its own demo with the matching skin', async ({ page }) => {
  for (const { skin, name } of slotTitles) {
    await page.goto('/games');
    await page.getByRole('button', { name: 'Slots', exact: true }).click();
    const artwork = page.getByRole('link', { name: `About ${name}` });
    await expect(artwork).toHaveAttribute('href', `/games/${skin}`);
    await expect(artwork.locator('.tumble-game-logo')).toHaveAttribute(
      'src',
      `/images/${skin}-logo.webp`,
    );
    await page.getByRole('link', { name: `Play ${name} demo` }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`${name}.`);
    const frame = page.getByTitle(`${name} demo`);
    await expect(frame).toBeVisible();
    const url = new URL((await frame.getAttribute('src'))!, page.url());
    expect(url.searchParams.get('demo')).toBe('1');
    expect(url.searchParams.get('game')).toBe('tumble');
    expect(url.searchParams.get('skin')).toBe(skin);
  }
});

test('the featured game uses the matching desktop and mobile artwork', async ({ page }) => {
  await page.goto('/');
  const hero = page.getByRole('region', { name: 'Featured games' });
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 850 });
    for (const name of ['Mines', 'Shell', 'Blackjack', 'HiLo']) {
      await hero.getByRole('button', { name, exact: true }).click();
      const file = `${name.toLowerCase()}-title${width === 375 ? '-mobile' : ''}.webp`;
      await expect
        .poll(() =>
          hero
            .locator('.banner-image')
            .evaluate((image: HTMLImageElement) =>
              image.complete && image.naturalWidth ? image.currentSrc : '',
            ),
        )
        .toContain(`/images/banners/${file}`);
    }
  }
});

test('a catalogue Play demo link opens the selected game immediately', async ({ page }) => {
  await page.goto('/games');
  await page.getByRole('link', { name: 'Play Mines demo' }).click();
  await expect(page).toHaveURL(/\/games\/mines\?play=1#demo$/);
  await expect(page.locator('iframe')).toHaveAttribute('src', /game=mines/);
  await expect(page.frameLocator('iframe').getByText('Demo client connected')).toBeVisible();
  await page.getByRole('button', { name: 'Close demo' }).click();
  await expect(page.locator('iframe')).toHaveCount(0);
});

for (const [id, name] of [
  ['tumble', 'Tumble'],
  ['plinko', 'Plinko'],
  ['mines', 'Mines'],
  ['spire', 'Moon Spire'],
  ['blackjack', 'Blackjack'],
  ['hilo', 'HiLo'],
  ['wheel', 'Star Wheel'],
  ['shell', 'Shell'],
]) {
  test(`${name} mounts the correct demo on demand and can close it`, async ({ page }) => {
    await page.goto(`/games/${id}`);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(name!);
    await expect(page.locator('iframe')).toHaveCount(0);
    await page.getByRole('button', { name: 'Play demo', exact: true }).click();
    const frame = page.locator('iframe');
    await expect(frame).toBeVisible();
    const url = new URL((await frame.getAttribute('src'))!, page.url());
    expect(url.searchParams.get('game')).toBe(id);
    expect(url.searchParams.get('skin')).toBe(id === 'tumble' ? 'blossom-bounty' : null);
    await expect(page.frameLocator('iframe').getByText('Demo client connected')).toBeVisible();
    await page.getByRole('button', { name: 'Close demo' }).click();
    await expect(frame).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Play demo', exact: true })).toBeVisible();
  });
}

test('the branded player recovers when the demo document never starts', async ({ page }) => {
  let attempts = 0;
  await page.route(
    (url) => url.searchParams.get('game') === 'mines',
    (route) =>
      route.fulfill({
        contentType: 'text/html',
        body:
          ++attempts === 1
            ? 'Game service unavailable'
            : "<button>Bet</button><script>parent.postMessage('wagerweave:demo-mounted', '*');</script>",
      }),
  );
  await page.clock.install();
  await page.goto('/games/mines');
  await page.getByRole('button', { name: 'Play demo', exact: true }).click();
  const stage = page.locator('.player-stage');
  await expect(stage.getByRole('img', { name: 'Wagerweave' })).toBeVisible();
  await expect(stage.getByRole('status')).toHaveText('Loading');
  await page.evaluate(() => window.postMessage('wagerweave:demo-mounted', window.location.origin));
  await page.clock.fastForward(20_001);
  await expect(stage.getByRole('alert')).toHaveText('The demo could not open.');
  await stage.getByRole('button', { name: 'Retry' }).click();
  await expect(page.frameLocator('iframe').getByRole('button', { name: 'Bet' })).toBeEnabled();
  await expect(stage.getByRole('img', { name: 'Wagerweave' })).toHaveCount(0);
});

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

test('fullscreen fallback keeps focus in the player and accepts Escape from the demo', async ({
  page,
}) => {
  await page.addInitScript(() => {
    HTMLElement.prototype.requestFullscreen = () => Promise.reject(new Error('Unavailable'));
  });
  await page.route(
    (url) => url.searchParams.has('game'),
    (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: `<button>Bet</button><script>
          parent.postMessage('wagerweave:demo-mounted', '*');
          document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape') parent.postMessage('wagerweave:demo-escape', '*');
          });
        </script>`,
      }),
  );
  await page.goto('/games/mines');
  await page.getByRole('button', { name: 'Play demo', exact: true }).click();
  await page.getByRole('button', { name: 'Enter fullscreen' }).press('Enter');
  const player = page.getByRole('dialog', { name: 'Mines demo' });
  await expect(player.getByRole('button', { name: 'Exit fullscreen' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Shift+Tab');
  expect(await player.evaluate((element) => element.contains(document.activeElement))).toBe(true);

  await page.evaluate(() => window.postMessage('wagerweave:demo-escape', window.location.origin));
  const bet = page.frameLocator('iframe').getByRole('button', { name: 'Bet' });
  await bet.press('Escape');
  await expect(player).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Enter fullscreen' })).toBeFocused();
  await expect(page.getByRole('link', { name: 'Back to the collection' })).toBeVisible();
});

test('the featured banner fills a wide viewport at its height cap', async ({ page }) => {
  await page.setViewportSize({ width: 2200, height: 1100 });
  await page.goto('/');
  const hero = page.getByRole('region', { name: 'Featured games' });
  await expect(hero).toBeVisible();
  const width = await hero.evaluate((element) => ({
    actual: element.getBoundingClientRect().width,
    available: document.documentElement.clientWidth,
  }));
  expect(width.actual).toBeCloseTo(width.available);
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
