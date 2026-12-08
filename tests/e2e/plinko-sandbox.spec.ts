import { test } from '@playwright/test';
import { playPlinkoSandboxRound } from './support/plinko-sandbox';

const clientUrl = process.env.PLAYWRIGHT_BASE_URL;
const operatorKey = process.env.PLAYWRIGHT_SANDBOX_OPERATOR_KEY;
const lobbyUrl = process.env.PLAYWRIGHT_OPERATOR_SANDBOX_URL;
test.use({ trace: 'off', reducedMotion: 'reduce' });
test.skip(
  !operatorKey || !lobbyUrl || !clientUrl,
  'Requires the Operator Sandbox and a Plinko-enabled RGS sandbox',
);

test('launches Plinko from the operator lobby and recovers a tracked batch', async ({ page }) => {
  await playPlinkoSandboxRound(page, {
    clientUrl: clientUrl!,
    lobbyUrl: lobbyUrl!,
    operatorKey: operatorKey!,
  });
});
