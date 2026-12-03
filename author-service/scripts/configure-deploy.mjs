import { readFileSync, writeFileSync } from 'node:fs';

const [origin, databaseId, clientId] = process.argv.slice(2);
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const template = new URL('../wrangler.example.jsonc', import.meta.url);
const target = new URL('../wrangler.jsonc', import.meta.url);

try {
  const config = JSON.parse(readFileSync(template, 'utf8'));
  const originPrefix = 'https://' + config.name + '.';
  const originSuffix = '.workers.dev';
  const subdomain = origin?.slice(originPrefix.length, -originSuffix.length);
  if (
    !origin?.startsWith(originPrefix) ||
    !origin.endsWith(originSuffix) ||
    !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(subdomain)
  ) {
    throw new Error(`作者地址应为 ${originPrefix}<账号子域>${originSuffix}，末尾省略斜杠。`);
  }
  if (!/^[a-f\d]{32}$/i.test(accountId || '')) {
    throw new Error('先将 32 位 Cloudflare Account ID 设为 CLOUDFLARE_ACCOUNT_ID。');
  }
  if (!/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(databaseId || '')) {
    throw new Error('第二个参数应为 D1 数据库 UUID。');
  }
  if (!/^[a-z\d]+$/i.test(clientId || '') || process.argv.length !== 5) {
    throw new Error('第三个参数应为 GitHub OAuth App 的 Client ID。');
  }
  config.account_id = accountId;
  config.d1_databases[0].database_id = databaseId;
  config.vars.AUTHOR_ORIGIN = origin;
  config.vars.GITHUB_CLIENT_ID = clientId;
  writeFileSync(target, JSON.stringify(config, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  console.log('已生成本地 wrangler.jsonc。');
} catch (error) {
  console.error(
    error.code === 'EEXIST' ? 'wrangler.jsonc 已存在，请检查并沿用原有配置。' : error.message,
  );
  process.exitCode = 1;
}
