import { cp, mkdir, mkdtemp, rename, rm, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../../', import.meta.url));
const service = join(root, 'author-service');
const source = join(root, 'dist');
const folders = ['author', '_astro', 'author-tools'];
for (const file of ['author/index.html', 'author-tools/evan-site-drafts.zip']) await stat(join(source, file));
const staged = await mkdtemp(join(service, '.assets-'));
try {
  for (const folder of folders) await cp(join(source, folder), join(staged, folder), { recursive: true });
  await mkdir(service, { recursive: true });
  await rm(join(service, 'static'), { recursive: true, force: true });
  await rename(staged, join(service, 'static'));
  console.log('作者页、公开前端资源和 Obsidian 安装包已准备好。');
} finally { await rm(staged, { recursive: true, force: true }); }
