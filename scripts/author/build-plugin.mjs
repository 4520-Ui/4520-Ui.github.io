import { build } from 'esbuild';
import { copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const src = fileURLToPath(new URL('../../integrations/obsidian-author/', import.meta.url));
const output = resolve(process.argv[2] || 'dist/author-tools');
const temp = await mkdtemp(join(tmpdir(), 'evan-plugin-'));
try {
  const plugin = join(temp, 'evan-site-drafts');
  await mkdir(plugin);
  const result = await build({ entryPoints: [join(src, 'plugin.mjs')], format: 'cjs', bundle: true,
    platform: 'browser', external: ['obsidian'], target: 'es2022', write: false,
    footer: { js: 'module.exports = module.exports.default;' } });
  await writeFile(join(plugin, 'main.js'), result.outputFiles[0].contents);
  await copyFile(join(src, 'manifest.json'), join(plugin, 'manifest.json'));
  await mkdir(output, { recursive: true });
  execFileSync('zip', ['-q', '-X', join(temp, 'evan-site-drafts.zip'), 'evan-site-drafts/manifest.json', 'evan-site-drafts/main.js'], { cwd: temp });
  await copyFile(join(temp, 'evan-site-drafts.zip'), join(output, 'evan-site-drafts.zip'));
  console.log('Obsidian 插件已生成于 ' + output);
} finally { await rm(temp, { recursive: true, force: true }); }
