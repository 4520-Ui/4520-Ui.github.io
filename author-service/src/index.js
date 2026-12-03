import { callback, checkWrite, login, logout, session } from './auth.js';
import { draftMedia, drafts, importDraft } from './drafts.js';
import {
  all,
  hash,
  isoNow,
  json,
  privateHeaders,
  readJson,
  RequestError,
  requireThat,
  run,
  token,
} from './http.js';
import { publish } from './publication.js';

async function devices(request, env, id, origin) {
  if (id) {
    await run(env.DB, 'DELETE FROM devices WHERE id=?', id);
    return json({ revoked: true });
  }
  if (request.method === 'GET')
    return json({
      devices: await all(
        env.DB,
        'SELECT id,name,created_at AS createdAt FROM devices ORDER BY created_at DESC',
      ),
    });
  const { name } = await readJson(request);
  requireThat(
    typeof name === 'string' && name.trim().length >= 1 && name.trim().length <= 80,
    400,
    '请输入设备名称。',
  );
  const device = { id: crypto.randomUUID(), name: name.trim(), createdAt: isoNow() };
  const secret = 'obs_' + token();
  await run(
    env.DB,
    'INSERT INTO devices(id,name,created_at,token_hash) VALUES (?,?,?,?)',
    device.id,
    device.name,
    device.createdAt,
    await hash(secret),
  );
  return json({ device, token: secret, importUrl: origin + '/api/import' }, 201);
}

async function serveAsset(request, env, path) {
  if (path === '/')
    return new Response(null, { status: 302, headers: { ...privateHeaders, Location: '/author/' } });
  if (path === '/author')
    return new Response(null, { status: 308, headers: { ...privateHeaders, Location: '/author/' } });
  const isPage = path === '/author/';
  const pluginDownload = path === '/author-tools/evan-site-drafts.zip';
  requireThat(
    (request.method === 'GET' || request.method === 'HEAD') &&
      (isPage ||
        pluginDownload ||
        /^(\/_astro\/|\/fonts\/|\/images\/|\/favicon)[\w./-]+\.(css|js|woff2?|ttf|png|webp|svg|ico|jpg|jpeg)$/.test(
          path,
        )),
    404,
    '找不到这个页面。',
  );
  requireThat(env.ASSETS, 503, '作者页面尚未构建。');
  const asset = await env.ASSETS.fetch(request);
  const headers = new Headers(asset.headers);
  for (const [key, value] of Object.entries(privateHeaders))
    if (isPage || key !== 'Cache-Control') headers.set(key, value);
  if (!isPage) return new Response(asset.body, { status: asset.status, headers });
  const html = await asset.text();
  const inline = [];
  for (const tag of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/\bsrc\s*=/.test(tag[1]) || !tag[2].trim()) continue;
    const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(tag[2])));
    inline.push("'sha256-" + btoa(String.fromCharCode(...bytes)) + "'");
  }
  headers.set(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' " +
      inline.join(' ') +
      "; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; form-action 'self'",
  );
  return new Response(request.method === 'HEAD' ? null : html, { status: asset.status, headers });
}

export async function handleRequest(request, env, remote = fetch) {
  const url = new URL(request.url);
  try {
    requireThat(url.origin === env.AUTHOR_ORIGIN, 404, '作者地址未配置。');
    const path = url.pathname;
    const method = request.method;
    if (path === '/auth/login' && method === 'GET') return await login(env, url.origin);
    if (path === '/auth/callback' && method === 'GET') return await callback(request, env, url, remote);
    if (!path.startsWith('/api/')) return await serveAsset(request, env, path);
    if (path === '/api/import' && method === 'POST') return await importDraft(request, env, url.origin);
    const auth = await session(request, env);
    if (path === '/api/session' && method === 'GET')
      return json(
        auth
          ? { authenticated: true, csrfToken: auth.csrf, login: env.AUTHOR_LOGIN || 'Evan Wu' }
          : { authenticated: false },
      );
    requireThat(auth, 401, '请使用作者账号登录。');
    if (method !== 'GET') checkWrite(request, auth, url.origin);
    if (path === '/api/logout' && method === 'POST') return await logout(env, auth);
    const parts = path.split('/').slice(2);
    const [section, id, action, mediaId] = parts;
    if (id) requireThat(/^[a-f0-9-]{36}$/i.test(id), 404, '找不到对应资料。');
    if (
      section === 'devices' &&
      ((parts.length === 1 && ['POST', 'GET'].includes(method)) ||
        (parts.length === 2 && method === 'DELETE'))
    )
      return await devices(request, env, id, url.origin);
    if (section === 'drafts') {
      if (
        (parts.length === 1 && ['POST', 'GET'].includes(method)) ||
        (parts.length === 2 && ['GET', 'PUT'].includes(method))
      )
        return await drafts(request, env, id);
      if (
        action === 'media' &&
        ((parts.length === 3 && ['GET', 'POST'].includes(method)) ||
          (parts.length === 4 && method === 'GET' && /^[a-f0-9]{64}$/.test(mediaId)))
      )
        return await draftMedia(request, env, id, mediaId);
      if (
        parts.length === 3 &&
        ((action === 'publish' && method === 'POST') || (action === 'publication' && method === 'GET'))
      )
        return await publish(request, env, id, remote);
    }
    throw new RequestError(404, '接口不存在。');
  } catch (error) {
    const status = error instanceof RequestError ? error.status : 500;
    const message = error instanceof RequestError ? error.message : '请求未能完成，请稍后重试。';
    return json({ error: message, message }, status);
  }
}
export default {
  fetch(request, env) {
    return handleRequest(request, env);
  },
};
