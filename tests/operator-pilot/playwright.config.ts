import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';
import { origin, staffPasswordHash, staffUsername } from '../../apps/backoffice/web/e2e/settings';
import {
  apiPort,
  backofficePort,
  clientUrl,
  lobbyUrl,
  mockOperatorUrl,
  operatorKey,
  plinkoPort,
  rgsPort,
  tumblePort,
} from './settings';

const database = process.env.OPERATOR_PILOT_DATABASE_URL;
if (!database) {
  throw new Error('Set OPERATOR_PILOT_DATABASE_URL to a disposable PostgreSQL database.');
}

export default defineConfig({
  testDir: '.',
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: 'line',
  use: {
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
  },
  webServer: {
    command: 'node apps/backoffice/web/e2e/serve.mjs operator-pilot',
    cwd: fileURLToPath(new URL('../..', import.meta.url)),
    url: origin(backofficePort) + '/api/backoffice/csrf',
    timeout: 90_000,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
    env: {
      BACKOFFICE_TEST_WEB_PORT: String(backofficePort),
      BACKOFFICE_API_URL: origin(apiPort),
      BACKOFFICE_ADDR: '127.0.0.1:' + apiPort,
      BACKOFFICE_RGS_URL: origin(rgsPort),
      BACKOFFICE_USERNAME: staffUsername,
      BACKOFFICE_PASSWORD_HASH: staffPasswordHash,
      BACKOFFICE_PERMISSIONS: '',
      SERVER_SERVLET_SESSION_COOKIE_SECURE: 'false',
      RGS_ADDR: '127.0.0.1:' + rgsPort,
      RGS_MODE: 'sandbox',
      RGS_OPERATIONS_ENABLED: 'true',
      RGS_SEAMLESS_WALLET_URL: '',
      RGS_SEAMLESS_WALLET_TOKEN: '',
      RGS_DATABASE_URL: database,
      RGS_SANDBOX_OPERATOR_KEY: operatorKey,
      TUMBLE_ENGINE_URL: origin(tumblePort),
      PLINKO_ENGINE_URL: origin(plinkoPort),
      SHELL_ENGINE_URL: '',
      OPERATOR_PILOT_CLIENT_URL: clientUrl,
      OPERATOR_PILOT_LOBBY_URL: lobbyUrl,
      OPERATOR_SANDBOX_MOCK_URL: mockOperatorUrl,
    },
  },
});
