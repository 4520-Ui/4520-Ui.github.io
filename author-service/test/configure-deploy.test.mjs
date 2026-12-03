import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const account = '0123456789abcdef0123456789abcdef';
const database = '12345678-1234-1234-1234-123456789abc';
const origin = 'https://evan-author.example.workers.dev';
const client = 'Ov23liLocalTest123';

function setup(t) {
  const directory = mkdtempSync(join(tmpdir(), 'evan-author-config-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  mkdirSync(join(directory, 'scripts'));
  for (const file of ['wrangler.example.jsonc', 'scripts/configure-deploy.mjs']) {
    copyFileSync(new URL('../' + file, import.meta.url), join(directory, file));
  }
  return {
    config: join(directory, 'wrangler.jsonc'),
    run: (...args) =>
      spawnSync(process.execPath, ['scripts/configure-deploy.mjs', ...args], {
        cwd: directory,
        env: { ...process.env, CLOUDFLARE_ACCOUNT_ID: account },
        encoding: 'utf8',
      }),
  };
}

test('configures the chosen D1 and preserves the configuration on re-run', (t) => {
  const { config, run } = setup(t);
  const result = run(origin, database, client);
  assert.equal(result.status, 0, result.stderr);
  const original = readFileSync(config, 'utf8');
  const generated = JSON.parse(original);
  assert.equal(generated.account_id, account);
  assert.equal(generated.d1_databases[0].database_id, database);
  assert.equal(generated.vars.AUTHOR_ORIGIN, origin);
  assert.equal(generated.vars.GITHUB_CLIENT_ID, client);
  assert.equal(generated.vars.AUTHOR_GITHUB_ID, '216126717');
  assert.equal(generated.vars.GITHUB_REPOSITORY, '4520-Ui/4520-Ui.github.io');
  assert.deepEqual(generated.secrets.required, ['GITHUB_CLIENT_SECRET', 'PUBLISH_TOKEN']);
  assert.equal(run(origin, '11111111-1111-1111-1111-111111111111', client).status, 1);
  assert.equal(readFileSync(config, 'utf8'), original);
});

test('rejects an invalid origin or database UUID without generating a config', (t) => {
  const { config, run } = setup(t);
  assert.equal(run(origin + '/auth/callback', database, client).status, 1);
  assert.equal(run(origin, 'evan-author', client).status, 1);
  assert.equal(existsSync(config), false);
});
