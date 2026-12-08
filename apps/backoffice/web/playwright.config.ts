import { defineConfig } from '@playwright/test';
import {
  apiPort,
  backofficePort,
  origin,
  rgsPort,
  shellPort,
  staffPasswordHash,
  staffUsername,
  tumblePort,
} from './e2e/settings';

const database = process.env.BACKOFFICE_TEST_DATABASE_URL;
if (!database) {
  throw new Error('Set BACKOFFICE_TEST_DATABASE_URL to a disposable PostgreSQL database.');
}

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: 'line',
  use: {
    baseURL: origin(backofficePort),
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command: 'node apps/backoffice/web/e2e/serve.mjs',
    cwd: process.cwd(),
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
      BACKOFFICE_PERMISSIONS: 'games.manage,operators.manage,promotions.manage,limits.manage',
      SERVER_SERVLET_SESSION_COOKIE_SECURE: 'false',
      RGS_ADDR: '127.0.0.1:' + rgsPort,
      RGS_MODE: 'sandbox',
      RGS_OPERATIONS_ENABLED: 'true',
      RGS_SEAMLESS_WALLET_URL: '',
      RGS_DATABASE_URL: database,
      TUMBLE_ENGINE_URL: origin(tumblePort),
      SHELL_ENGINE_URL: origin(shellPort),
    },
  },
});
