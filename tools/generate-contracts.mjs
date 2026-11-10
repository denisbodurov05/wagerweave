import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const bin = resolve(root, '.tools');
mkdirSync(bin, { recursive: true });
function run(command, args, cwd = root) {
  const result = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    env: { ...process.env, GOBIN: bin },
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
run('go', ['install', 'google.golang.org/protobuf/cmd/protoc-gen-go@v1.36.11']);
run('go', ['install', 'connectrpc.com/connect/cmd/protoc-gen-connect-go@v1.19.1']);
run(resolve(root, 'node_modules/.bin/buf'), ['generate'], resolve(root, 'libs/contracts'));
