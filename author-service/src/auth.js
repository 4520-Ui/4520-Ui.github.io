import { digest, hash, json, one, privateHeaders, requireThat, run, token } from './http.js';

const sessionName = '__Host-author-session';
const stateName = '__Host-author-oauth';
const day = 86400;

function cookie(name, value, age) {
  return name + '=' + value + '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' + age;
}
function readCookie(request, name) {
  const prefix = name + '=';
  return (request.headers.get('cookie') || '')
    .split(';')
    .map((x) => x.trim())
    .find((x) => x.startsWith(prefix))
    ?.slice(prefix.length);
}
function redirect(location, cookies) {
  const headers = new Headers({ ...privateHeaders, Location: location });
  for (const value of cookies) headers.append('Set-Cookie', value);
  return new Response(null, { status: 303, headers });
}
function oauthConfigured(env) {
  requireThat(
    env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET && /^\d+$/.test(env.AUTHOR_GITHUB_ID || ''),
    503,
    '作者登录尚未配置。',
  );
}

export async function login(env, origin) {
  oauthConfigured(env);
  const state = token();
  const verifier = token();
  const encoded = btoa(String.fromCharCode(...(await digest(verifier))))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  const dest = new URL('https://github.com/login/oauth/authorize');
  dest.search = new URLSearchParams({
    client_id: env.GITHUB_CLIENT_ID,
    redirect_uri: origin + '/auth/callback',
    state,
    code_challenge: encoded,
    code_challenge_method: 'S256',
  });
  return redirect(dest.href, [cookie(stateName, state + '.' + verifier, 600)]);
}

export async function callback(request, env, url, fetchRemote) {
  oauthConfigured(env);
  const [state, verifier] = (readCookie(request, stateName) || '').split('.');
  const code = url.searchParams.get('code');
  requireThat(
    state && verifier && state === url.searchParams.get('state') && code,
    403,
    '登录已失效，请从作者入口重新登录。',
  );
  const response = await fetchRemote('https://github.com/login/oauth/access_token', {
    method: 'POST',
    redirect: 'manual',
    headers: { Accept: 'application/json', 'User-Agent': 'Evan-Wu-Author' },
    body: new URLSearchParams({
      client_id: env.GITHUB_CLIENT_ID,
      client_secret: env.GITHUB_CLIENT_SECRET,
      redirect_uri: url.origin + '/auth/callback',
      code,
      code_verifier: verifier,
    }),
  });
  const access = response.ok && (await response.json()).access_token;
  requireThat(access, 403, '登录授权失败，请重新登录。');
  const user = await fetchRemote('https://api.github.com/user', {
    redirect: 'manual',
    headers: {
      Authorization: 'Bearer ' + access,
      'User-Agent': 'Evan-Wu-Author',
      Accept: 'application/vnd.github+json',
    },
  });
  requireThat(user.ok, 403, '无法确认作者身份。');
  const identity = await user.json();
  requireThat(String(identity.id) === env.AUTHOR_GITHUB_ID, 403, '这个账号没有作者权限。');
  const secret = token();
  await run(env.DB, 'DELETE FROM sessions WHERE expires <= ?', Date.now());
  await run(
    env.DB,
    'INSERT INTO sessions(token_hash,csrf,expires) VALUES (?,?,?)',
    await hash(secret),
    token(),
    Date.now() + day * 1000,
  );
  return redirect('/author/', [cookie(stateName, '', 0), cookie(sessionName, secret, day)]);
}

export async function session(request, env) {
  const secret = readCookie(request, sessionName);
  if (!secret || !/^[0-9a-f]{64}$/.test(secret)) return null;
  return one(
    env.DB,
    'SELECT token_hash,csrf FROM sessions WHERE token_hash=? AND expires>?',
    await hash(secret),
    Date.now(),
  );
}
export function checkWrite(request, auth, origin) {
  requireThat(
    request.headers.get('origin') === origin && request.headers.get('X-CSRF-Token') === auth.csrf,
    403,
    '页面授权已过期，请刷新后重试。',
  );
}
export async function logout(env, auth) {
  await run(env.DB, 'DELETE FROM sessions WHERE token_hash=?', auth.token_hash);
  return json({ authenticated: false }, 200, { 'Set-Cookie': cookie(sessionName, '', 0) });
}
