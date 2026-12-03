import assert from 'node:assert/strict';
import test from 'node:test';
import { handleRequest } from '../src/index.js';
import { createHarness } from './harness.mjs';

const png = Uint8Array.from(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAOGUd0UAAAAASUVORK5CYII=',
    'base64',
  ),
);
async function fixture(t) {
  const h = createHarness();
  t.after(h.dispose);
  const origin = h.env.AUTHOR_ORIGIN;
  let sessionCookie = '',
    csrf = '';
  async function call(path, method = 'GET', value, options = {}) {
    const headers = new Headers(options.headers);
    if (!options.anonymous && sessionCookie) headers.set('cookie', sessionCookie);
    if (!options.anonymous && csrf && method !== 'GET') {
      headers.set('Origin', origin);
      headers.set('X-CSRF-Token', csrf);
    }
    let body = value;
    if (value !== undefined && !(value instanceof FormData) && !(value instanceof Uint8Array)) {
      body = JSON.stringify(value);
      headers.set('Content-Type', 'application/json');
    }
    return handleRequest(new Request(origin + path, { method, headers, body }), h.env, h.fetchRemote);
  }
  async function signIn() {
    const start = await call('/auth/login');
    assert.equal(start.status, 303);
    const url = new URL(start.headers.get('location'));
    assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
    const stateCookie = start.headers.getSetCookie()[0].split(';')[0];
    const done = await call(
      '/auth/callback?code=test-code&state=' + url.searchParams.get('state'),
      'GET',
      undefined,
      { anonymous: true, headers: { Cookie: stateCookie } },
    );
    if (done.status === 303) {
      sessionCookie = done.headers
        .getSetCookie()
        .find((x) => x.startsWith('__Host-author-session='))
        .split(';')[0];
      const info = await (await call('/api/session')).json();
      assert.equal(info.authenticated, true);
      csrf = info.csrfToken;
    }
    return done;
  }
  const makeDraft = async (extra = {}) => {
    const result = await call('/api/drafts', 'POST', {
      title: 'PAF',
      slug: 'paf',
      summary: '公开公式说明',
      body: '公开正文',
      sourceBody: '私密学习材料',
      sourceKey: 'from-obsidian',
      ...extra,
    });
    assert.equal(result.status, 201, JSON.stringify(await result.clone().json()));
    return (await result.json()).draft;
  };
  async function pair() {
    const result = await call('/api/devices', 'POST', { name: '电脑' });
    assert.equal(result.status, 201);
    return result.json();
  }
  async function sendImport(token, body, options = {}) {
    const form = new FormData();
    form.set(
      'manifest',
      JSON.stringify({
        sourceKey: 'stable-note',
        title: 'PAF 入门',
        body,
        assets: options.image ? [{ field: 'a0', name: '示意图.png' }] : [],
        ...options.manifest,
      }),
    );
    if (options.image) form.set('a0', new Blob([png], { type: 'image/png' }), '示意图.png');
    return call('/api/import', 'POST', form, {
      anonymous: true,
      headers: { Authorization: 'Bearer ' + token },
    });
  }
  return { ...h, call, signIn, makeDraft, pair, sendImport, origin, cookies: () => sessionCookie };
}

test('OAuth requires the bound state and author ID, and writes require an origin and CSRF token', async (t) => {
  const h = await fixture(t);
  assert.equal((await h.call('/api/drafts')).status, 401);
  assert.equal((await h.call('/auth/callback?code=test-code&state=made-up')).status, 403);
  h.git.identity = '7';
  assert.equal((await h.signIn()).status, 403);
  h.git.identity = '42';
  assert.equal((await h.signIn()).status, 303);
  assert.equal(
    (
      await h.call(
        '/api/drafts',
        'POST',
        {},
        { anonymous: true, headers: { Cookie: h.cookies(), Origin: 'https://other.example' } },
      )
    ).status,
    403,
  );
  await h.makeDraft();
  assert.equal((await (await h.call('/api/drafts')).json()).drafts[0].body, undefined);
  assert.equal((await h.call('/api/logout', 'POST', {})).status, 200);
  assert.equal((await h.call('/api/drafts')).status, 401);
});

test('an Obsidian device can import private drafts and attachments, never read or publish, and can be revoked', async (t) => {
  const h = await fixture(t);
  await h.signIn();
  const { token, device } = await h.pair();
  const body = '私密介绍\n\n![图](author-asset:a0)\n\n[[私人日记]]\n\n行内代码 `author-asset:a0`';
  const first = await h.sendImport(token, body, { image: true });
  assert.equal(first.status, 201, JSON.stringify(await first.clone().json()));
  const { draftId, authorUrl } = await first.json();
  assert.equal(authorUrl, h.origin + '/author/?draft=' + draftId);
  const path = '/api/drafts/' + draftId;
  const original = (await (await h.call(path)).json()).draft;
  assert.equal(original.body, original.sourceBody);
  assert.match(original.body, /\[\[私人日记\]\]/);
  assert.match(original.body, /`author-asset:a0`/);
  const { media } = await (await h.call(path + '/media')).json();
  assert.equal(media.length, 1);
  assert.match(original.body, new RegExp(media[0].url));
  const blob = await h.call(media[0].url);
  assert.deepEqual(new Uint8Array(await blob.arrayBuffer()), png);
  const deviceHeaders = { anonymous: true, headers: { Authorization: 'Bearer ' + token } };
  assert.equal((await h.call(path, 'GET', undefined, deviceHeaders)).status, 401);
  assert.equal((await h.call(media[0].url, 'GET', undefined, deviceHeaders)).status, 401);
  assert.equal(
    (await h.call(path + '/publish', 'POST', { revision: 1, mediaIds: [] }, deviceHeaders)).status,
    401,
  );
  assert.equal((await (await h.sendImport(token, body, { image: true })).json()).changed, false);
  const edited = await h.call(path, 'PUT', { revision: 1, body: '网站的新开头', title: '网站标题' });
  assert.equal(edited.status, 200);
  const update = await h.sendImport(token, body + '\n改一个下标', { image: true });
  assert.equal(update.status, 200);
  const pending = (await (await h.call(path)).json()).draft;
  assert.equal(pending.body, '网站的新开头');
  assert.equal(pending.sourceBody, original.sourceBody);
  assert.match(pending.pendingSourceBody, /改一个下标/);
  assert.equal(pending.pendingSourceTitle, 'PAF 入门');
  const conflict = await h.call(path, 'PUT', { revision: 2, body: 'stale overwrite' });
  assert.equal(conflict.status, 409);
  assert.equal(
    (
      await h.call(path, 'PUT', {
        revision: pending.revision,
        body: '网站的新开头，保留下标',
        sourceBody: pending.pendingSourceBody,
        pendingSourceBody: null,
        pendingSourceTitle: null,
      })
    ).status,
    200,
  );
  assert.equal(
    (await (await h.sendImport(token, body + '\n改一个下标', { image: true })).json()).changed,
    false,
  );
  await h.call('/api/devices/' + device.id, 'DELETE');
  assert.equal((await h.sendImport(token, 'new')).status, 401);
});

test('private links, unchecked/redundant media and invalid dates are rejected before Git sees content', async (t) => {
  const h = await fixture(t);
  await h.signIn();
  const draft = await h.makeDraft({ body: '[[私人笔记]]' });
  const path = '/api/drafts/' + draft.id;
  const result = await h.call(path + '/publish', 'POST', { revision: 1, mediaIds: [] });
  assert.equal(result.status, 422);
  let rev = 1;
  for (const change of [
    { body: '<i>raw</i>' },
    { body: '[private](file:///private/file)' },
    { body: '公式', date: '2026-02-31' },
    { body: '[失效链接](/unavailable/)', date: '2026-02-28' },
  ]) {
    await h.call(path, 'PUT', { revision: rev, ...change });
    rev++;
    assert.equal((await h.call(path + '/publish', 'POST', { revision: rev, mediaIds: [] })).status, 422);
  }
  await h.call(path, 'PUT', { revision: rev, body: '公开' });
  rev++;
  assert.equal(
    (await h.call(path + '/publish', 'POST', { revision: rev, mediaIds: ['a'.repeat(64)] })).status,
    422,
  );
  assert.equal(h.git.history.length, 0);
});

test('publication commits only allowlisted fields and selected bytes in a single non-forced ref update, then verifies live Pages', async (t) => {
  const h = await fixture(t);
  await h.signIn();
  const draft = await h.makeDraft();
  const path = '/api/drafts/' + draft.id;
  const img = (
    await (
      await h.call(path + '/media', 'POST', png, {
        headers: { 'Content-Type': 'image/png', 'X-Filename': encodeURIComponent('我的私人文件名.png') },
      })
    ).json()
  ).media;
  const docBody = '公式 $x_1$\n\n![说明](' + img.url + ')\n\n`[[示例语法]]`';
  await h.call(path, 'PUT', { body: docBody, revision: 1, pendingSourceBody: '私人差异' });
  assert.equal((await h.call(path + '/publish', 'POST', { revision: 2, mediaIds: [] })).status, 422);
  const result = await h.call(path + '/publish', 'POST', { revision: 2, mediaIds: [img.id] });
  assert.equal(result.status, 202, JSON.stringify(await result.clone().json()));
  assert.equal((await result.json()).publication.status, 'pending');
  const filepath = 'src/content/manual-notes/paf.md';
  assert.deepEqual(
    [...h.git.files.keys()].sort(),
    [filepath, 'public/author-media/paf/' + img.id + '.png', 'public/author-release/paf.json'].sort(),
  );
  const article = h.git.files.get(filepath).bytes.toString();
  assert.match(article, /publish: true/);
  assert.match(article, /公式 \$x_1\$/);
  assert.match(article, /\[\[示例语法\]\]/);
  assert.doesNotMatch(article, /sourceBody|pendingSourceBody|私人|\/api\/drafts\/|from-obsidian/);
  assert.equal(h.git.history.filter((r) => r.method === 'PATCH').length, 1);
  assert.equal((await h.call(path + '/publish', 'POST', { revision: 2, mediaIds: [img.id] })).status, 200);
  h.git.deploy();
  assert.equal((await (await h.call(path + '/publication')).json()).publication.status, 'live');
  assert.equal((await h.call(path, 'PUT', { revision: 2, slug: 'renamed' })).status, 409);
  await h.call(path, 'PUT', { revision: 2, body: '第二版' });
  assert.equal((await (await h.call(path + '/publication')).json()).publication.revision, 2);
  assert.ok(h.git.files.get(filepath).bytes.toString().includes('公式'));
});

test('existing notes are protected even when filename differs from frontmatter slug', async (t) => {
  const h = await fixture(t);
  await h.signIn();
  h.git.seed('src/content/notes/educated.md', '---\nslug: paf\n---\n已有文章');
  const draft = await h.makeDraft();
  const result = await h.call('/api/drafts/' + draft.id + '/publish', 'POST', { revision: 1, mediaIds: [] });
  assert.equal(result.status, 409);
  assert.equal(h.git.history.filter((r) => r.method === 'PATCH').length, 0);
  assert.deepEqual([...h.git.files.keys()], ['src/content/notes/educated.md']);
});

test('self references are checked privately against typography, duplicate headings and footnotes', async (t) => {
  const h = await fixture(t);
  await h.signIn();
  const body =
    '## Hardware -- trace\n\n## Hardware -- trace\n\n## 中文验证[^ref]\n\n[^ref]: footnote\n\n[重复](#hardware--trace-1) · [中文](/notes/paf/#中文验证1)';
  const draft = await h.makeDraft({ body: body + '\n\n[坏链接](#missing)' });
  const path = '/api/drafts/' + draft.id;
  assert.equal((await h.call(path + '/publish', 'POST', { revision: 1, mediaIds: [] })).status, 422);
  assert.equal(h.git.history.length, 0);
  await h.call(path, 'PUT', { revision: 1, body });
  const result = await h.call(path + '/publish', 'POST', { revision: 2, mediaIds: [] });
  assert.equal(result.status, 202, JSON.stringify(await result.clone().json()));
});

test('a failed non-fast-forward update is retryable and a lost successful response is reconciled by SHA', async (t) => {
  const h = await fixture(t);
  await h.signIn();
  const doc = await h.makeDraft();
  const path = '/api/drafts/' + doc.id;
  h.git.failNextRef = 'conflict';
  assert.equal((await h.call(path + '/publish', 'POST', { revision: 1, mediaIds: [] })).status, 409);
  h.git.failNextRef = 'after';
  const unknown = await h.call(path + '/publish', 'POST', { revision: 1, mediaIds: [] });
  assert.equal((await unknown.json()).publication.status, 'submitting');
  h.db.prepare('UPDATE drafts SET pub_started=? WHERE id=?').run(Date.now() - 150000, doc.id);
  assert.equal((await (await h.call(path + '/publication')).json()).publication.status, 'pending');
  h.git.latestConclusion = 'failure';
  assert.equal((await (await h.call(path + '/publication')).json()).publication.status, 'failed');
  const retry = await h.call(path + '/publish', 'POST', { revision: 1, mediaIds: [] });
  assert.equal((await retry.json()).publication.status, 'pending');
  h.git.deploy();
  assert.equal((await (await h.call(path + '/publication')).json()).publication.status, 'live');
  h.git.seed('src/content/manual-notes/paf.md', 'edited directly');
  await h.call(path, 'PUT', { revision: 1, body: 'another change' });
  assert.equal((await h.call(path + '/publish', 'POST', { revision: 2, mediaIds: [] })).status, 409);
  assert.equal(h.git.files.get('src/content/manual-notes/paf.md').bytes.toString(), 'edited directly');
});
