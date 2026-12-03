import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { createHarness } from './harness.mjs';

const service = fileURLToPath(new URL('../', import.meta.url));
const temporary = mkdtempSync(join(tmpdir(), 'evan-author-workerd-'));
let runtime;
let remote;
try {
  const bundle = process.argv[2] || join(temporary, 'index.js');
  if (!process.argv[2])
    execFileSync(
      process.execPath,
      [
        join(service, 'node_modules/wrangler/bin/wrangler.js'),
        'deploy',
        '--dry-run',
        '--config',
        'wrangler.example.jsonc',
        '--outdir',
        temporary,
      ],
      { cwd: service, stdio: 'inherit', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } },
    );
  const origin = 'https://workerd-author.test';
  remote = createHarness({ origin, siteOrigin: 'https://public.test' });
  const { DB: unusedDatabase, ...bindings } = remote.env;
  runtime = new Miniflare(
    convertV4MiniflareOptions({
      name: 'evan-author-native-test',
      modules: true,
      modulesRoot: dirname(bundle),
      scriptPath: bundle,
      compatibilityDate: '2026-11-01',
      compatibilityFlags: ['nodejs_compat'],
      d1Databases: ['DB'],
      bindings,
      outboundService: async (request) => {
        const result = await remote.fetchRemote(request.url, {
          method: request.method,
          headers: request.headers,
          body: request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.text(),
        });
        return new Response(await result.arrayBuffer(), { status: result.status, headers: result.headers });
      },
    }),
  );
  const db = await runtime.getD1Database('DB');
  const schema = readFileSync(join(service, 'migrations/0001_author.sql'), 'utf8');
  await db.batch(
    schema
      .split(';')
      .filter((v) => v.trim())
      .map((sql) => db.prepare(sql)),
  );
  const hash = (text) => createHash('sha256').update(text).digest('hex');
  const login = await runtime.dispatchFetch(origin + '/auth/login', { redirect: 'manual' });
  assert.equal(login.status, 303);
  const state = new URL(login.headers.get('location')).searchParams.get('state');
  const stateCookie = login.headers.getSetCookie()[0].split(';')[0];
  const authorized = await runtime.dispatchFetch(origin + '/auth/callback?code=test-code&state=' + state, {
    redirect: 'manual',
    headers: { Cookie: stateCookie },
  });
  assert.equal(authorized.status, 303, await authorized.clone().text());
  const cookie = authorized.headers
    .getSetCookie()
    .find((value) => value.startsWith('__Host-author-session='))
    .split(';')[0];
  const headers = { Cookie: cookie };
  const session = await runtime.dispatchFetch(origin + '/api/session', { headers });
  const { csrfToken } = await session.json();
  const writeHeaders = {
    ...headers,
    Origin: origin,
    'X-CSRF-Token': csrfToken,
    'Content-Type': 'application/json',
  };
  const device = await runtime.dispatchFetch(origin + '/api/devices', {
    method: 'POST',
    headers: writeHeaders,
    body: JSON.stringify({ name: 'workerd test' }),
  });
  assert.equal(device.status, 201, await device.clone().text());
  const { token: secret } = await device.json();
  const png = Uint8Array.from(
    Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAOGUd0UAAAAASUVORK5CYII=',
      'base64',
    ),
  );
  const data = new FormData();
  data.set(
    'manifest',
    JSON.stringify({
      sourceKey: 'test-key',
      title: 'PAF',
      body: '![示意图](author-asset:a0)',
      assets: [{ field: 'a0', name: '图.png' }],
    }),
  );
  data.set('a0', new Blob([png], { type: 'image/png' }), '图.png');
  // Serialize through standard Request, then pass actual bytes into workerd's fetch entrypoint.
  const encoded = new Request(origin + '/api/import', { method: 'POST', body: data });
  const imported = await runtime.dispatchFetch(encoded.url, {
    method: 'POST',
    headers: { 'content-type': encoded.headers.get('content-type'), Authorization: 'Bearer ' + secret },
    body: new Uint8Array(await encoded.arrayBuffer()),
  });
  assert.equal(imported.status, 201, await imported.clone().text());
  const { draftId } = await imported.json();
  const privatePath = origin + '/api/drafts/' + draftId;
  assert.equal((await runtime.dispatchFetch(privatePath)).status, 401);
  const page = await runtime.dispatchFetch(privatePath, { headers });
  assert.equal(page.status, 200, await page.clone().text());
  const { draft } = await page.json();
  const assetUrl = '/api/drafts/' + draftId + '/media/' + hash(png);
  assert.ok(draft.body.includes(assetUrl));
  const media = await runtime.dispatchFetch(origin + assetUrl, { headers });
  assert.equal(media.status, 200);
  assert.deepEqual(new Uint8Array(await media.arrayBuffer()), png);
  const edited = await runtime.dispatchFetch(privatePath, {
    method: 'PUT',
    headers: writeHeaders,
    body: JSON.stringify({ revision: 1, slug: 'demo', summary: '示意图说明' }),
  });
  assert.equal(edited.status, 200, await edited.clone().text());
  const published = await runtime.dispatchFetch(privatePath + '/publish', {
    method: 'POST',
    headers: writeHeaders,
    body: JSON.stringify({ revision: 2, mediaIds: [hash(png)] }),
  });
  if (published.status !== 202)
    console.error(
      'Publish diagnostics',
      await db.prepare('SELECT pub_status,pub_error,pub_sha FROM drafts WHERE id=?').bind(draftId).first(),
      remote.git.history.map(({ path, method }) => method + ' ' + path),
    );
  assert.equal(published.status, 202, await published.clone().text());
  remote.git.deploy();
  const confirmed = await runtime.dispatchFetch(privatePath + '/publication', { headers });
  assert.equal((await confirmed.json()).publication.status, 'live');
  console.log(
    'workerd + native D1: OAuth, device pairing, private multipart import, exact image bytes and simulated Git/Pages publish passed.',
  );
} finally {
  if (runtime) await runtime.dispose();
  remote?.dispose();
  rmSync(temporary, { recursive: true, force: true });
}
