import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

class LocalStatement {
  constructor(db, sql, args = []) {
    this.db = db;
    this.sql = sql;
    this.args = args;
  }
  bind(...args) {
    return new LocalStatement(
      this.db,
      this.sql,
      args.map((v) => (v instanceof ArrayBuffer ? new Uint8Array(v) : v)),
    );
  }
  first() {
    return this.db.prepare(this.sql).get(...this.args) || null;
  }
  all() {
    return { results: this.db.prepare(this.sql).all(...this.args) };
  }
  run() {
    return { meta: { changes: this.db.prepare(this.sql).run(...this.args).changes } };
  }
}
function d1(db) {
  return {
    prepare: (sql) => new LocalStatement(db, sql),
    batch(statements) {
      db.exec('BEGIN');
      try {
        const results = statements.map((st) => st.run());
        db.exec('COMMIT');
        return results;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
  };
}
const sha = (bytes) => createHash('sha1').update(bytes).digest('hex');
const response = (body, status = 200) => Response.json(body, { status });
const empty = sha('empty');

export function createHarness({
  origin = 'http://127.0.0.1:4400',
  siteOrigin = 'https://public.example',
  loginId = '42',
} = {}) {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys=ON');
  db.exec(readFileSync(new URL('../migrations/0001_author.sql', import.meta.url), 'utf8'));
  const env = {
    DB: d1(db),
    AUTHOR_ORIGIN: origin,
    SITE_ORIGIN: siteOrigin,
    AUTHOR_GITHUB_ID: '42',
    GITHUB_CLIENT_ID: 'test-client-id',
    GITHUB_CLIENT_SECRET: 'test-client-secret',
    PUBLISH_TOKEN: 'test-publish-token',
    GITHUB_REPOSITORY: 'test/website',
    PUBLISH_BRANCH: 'main',
  };
  const blobs = new Map(),
    trees = new Map([[empty, new Map()]]),
    commits = new Map([[empty, { tree: { sha: empty }, parents: [] }]]);
  let head = empty,
    live = new Map();
  function makeBlob(content) {
    const bytes = Buffer.from(content);
    const id = sha(Buffer.concat([Buffer.from('blob ' + bytes.length + '\0'), bytes]));
    blobs.set(id, bytes);
    return id;
  }
  const git = {
    history: [],
    failNextRef: null,
    latestConclusion: null,
    identity: loginId,
    get files() {
      return new Map(
        Array.from(trees.get(commits.get(head).tree.sha), ([path, id]) => [
          path,
          { sha: id, bytes: blobs.get(id) },
        ]),
      );
    },
    get head() {
      return head;
    },
    deploy() {
      live = git.files;
      git.latestConclusion = 'success';
    },
    seed(path, bytes) {
      const tree = new Map(trees.get(commits.get(head).tree.sha));
      tree.set(path, makeBlob(bytes));
      const tid = sha(JSON.stringify([...tree]));
      trees.set(tid, tree);
      const commit = sha(head + tid);
      commits.set(commit, { tree: { sha: tid }, parents: [head] });
      head = commit;
    },
  };
  async function fetchRemote(input, init = {}) {
    const url = new URL(input);
    if (url.origin === siteOrigin) {
      if (url.pathname === '/') return new Response('<h1>test site</h1>');
      const file = live.get('public' + url.pathname);
      return new Response(file?.bytes || '', { status: file ? 200 : 404 });
    }
    if (url.href === 'https://github.com/login/oauth/access_token') {
      const body = new URLSearchParams(init.body);
      return response(
        body.get('code') === 'test-code' &&
          body.get('code_verifier')?.length === 64 &&
          body.get('client_secret') === env.GITHUB_CLIENT_SECRET
          ? { access_token: 'test-user-token' }
          : { error: 'bad_code' },
      );
    }
    if (url.href === 'https://api.github.com/user') return response({ id: Number(git.identity) });
    const base = '/repos/' + env.GITHUB_REPOSITORY;
    if (
      url.origin !== 'https://api.github.com' ||
      !url.pathname.startsWith(base + '/') ||
      new Headers(init.headers).get('authorization') !== 'Bearer ' + env.PUBLISH_TOKEN
    )
      throw new Error('Unexpected mock destination');
    const path = url.pathname.slice(base.length);
    const method = init.method || 'GET';
    const body = init.body && JSON.parse(init.body);
    git.history.push({ path, method, body });
    if (path === '/git/ref/heads/main') return response({ object: { sha: head } });
    if (path === '/git/blobs' && method === 'POST')
      return response(
        { sha: makeBlob(Buffer.from(body.content, body.encoding === 'base64' ? 'base64' : 'utf8')) },
        201,
      );
    if (path.startsWith('/git/blobs/')) {
      const bytes = blobs.get(path.split('/').pop());
      return bytes ? response({ content: bytes.toString('base64') }) : response({}, 404);
    }
    if (path === '/git/trees' && method === 'POST') {
      const tree = new Map(trees.get(body.base_tree));
      for (const entry of body.tree) tree.set(entry.path, entry.sha || makeBlob(entry.content));
      const id = sha(JSON.stringify([...tree]));
      trees.set(id, tree);
      return response({ sha: id }, 201);
    }
    if (path.startsWith('/git/trees/')) {
      const tree = trees.get(path.split('/').pop());
      return tree
        ? response({
            truncated: false,
            tree: [...tree].map(([p, id]) => ({ path: p, type: 'blob', sha: id })),
          })
        : response({}, 404);
    }
    if (path === '/git/commits' && method === 'POST') {
      const id = sha(JSON.stringify(body));
      commits.set(id, { tree: { sha: body.tree }, parents: body.parents });
      return response({ sha: id }, 201);
    }
    if (path.startsWith('/git/commits/'))
      return response(
        commits.get(path.split('/').pop()) || {},
        commits.has(path.split('/').pop()) ? 200 : 404,
      );
    if (path === '/git/refs/heads/main' && method === 'PATCH') {
      const fail = git.failNextRef;
      git.failNextRef = null;
      if (fail === 'conflict' || body.force !== false || !commits.get(body.sha)?.parents.includes(head))
        return response({}, 422);
      head = body.sha;
      if (fail === 'after') throw new Error('simulated lost acknowledgement');
      return response({ object: { sha: head } });
    }
    if (path.startsWith('/compare/')) {
      const baseSha = path.slice('/compare/'.length).split('...')[0];
      let cursor = head;
      while (cursor !== baseSha && commits.get(cursor)?.parents.length)
        cursor = commits.get(cursor).parents[0];
      return response({
        status: cursor === baseSha ? (head === baseSha ? 'identical' : 'ahead') : 'diverged',
      });
    }
    if (path === '/actions/workflows/deploy.yml/runs')
      return response({
        workflow_runs: git.latestConclusion
          ? [{ status: 'completed', conclusion: git.latestConclusion }]
          : [],
      });
    throw new Error('Unexpected Git mock call: ' + method + ' ' + path);
  }
  return { env, fetchRemote, git, db, dispose: () => db.close() };
}
