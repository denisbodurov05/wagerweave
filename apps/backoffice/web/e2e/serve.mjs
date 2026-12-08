import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const children = [];
const env = {
  ...process.env,
  BACKOFFICE_RGS_TOKEN: randomBytes(32).toString('hex'),
  TUMBLE_ENGINE_TOKEN: randomBytes(32).toString('hex'),
  SHELL_ENGINE_TOKEN: randomBytes(32).toString('hex'),
};
const rgsJar = 'apps/gaming/rgs/target/rgs.jar';
let stopping = false;

function stop() {
  stopping = true;
  for (const child of children.toReversed()) child.kill('SIGTERM');
}

function start(name, command, args, overrides = {}, cwd = process.cwd()) {
  const child = spawn(command, args, {
    cwd,
    env: { ...env, ...overrides },
    stdio: 'inherit',
  });
  children.push(child);
  child.on('error', (error) => {
    console.error(name, error.message);
    process.exitCode = 1;
    stop();
  });
  child.on('exit', (code, signal) => {
    if (stopping) return;
    console.error(name + ' stopped before the test completed (' + (code ?? signal) + ')');
    process.exitCode = 1;
    stop();
  });
}

async function startStack() {
  const migrate = spawnSync('java', ['-jar', rgsJar, 'db', 'migrate'], { env, stdio: 'inherit' });
  if (migrate.status !== 0) throw new Error('Could not migrate the test database.');

  start('Tumble engine', './dist/apps/engine/tumble/server', [], {
    ENGINE_ADDR: new URL(env.TUMBLE_ENGINE_URL).host,
    ENGINE_MODE: 'sandbox',
    TUMBLE_DATABASE_URL: env.RGS_DATABASE_URL,
  });
  start('Shell engine', './dist/apps/engine/shell/server', [], {
    SHELL_ENGINE_ADDR: new URL(env.SHELL_ENGINE_URL).host,
  });
  start('RGS', 'java', ['-jar', rgsJar]);
  start('Backoffice API', 'java', ['-jar', 'apps/backoffice/api/target/backoffice-api.jar']);

  const deadline = Date.now() + 45_000;
  while (!stopping && Date.now() < deadline) {
    const ready = await fetch(env.BACKOFFICE_API_URL + '/readyz', {
      signal: AbortSignal.timeout(2000),
    }).then(
      (response) => response.ok,
      () => false,
    );
    if (ready) {
      start(
        'Backoffice web',
        process.execPath,
        [
          resolve('node_modules/next/dist/bin/next'),
          'dev',
          '--hostname',
          '127.0.0.1',
          '--port',
          env.BACKOFFICE_TEST_WEB_PORT,
        ],
        {},
        'apps/backoffice/web',
      );
      return;
    }
    await delay(250);
  }
  if (!stopping) throw new Error('Backoffice API and RGS did not become ready.');
}

process.on('SIGINT', stop);
process.on('SIGTERM', stop);
try {
  await startStack();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
  stop();
}
