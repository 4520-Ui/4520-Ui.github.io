import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { unified } from '@astrojs/markdown-remark';
import { siteMarkdownOptions } from './src/plugins/markdown.ts';
import { legacyPagePaths, withSiteBase } from './src/lib/site-paths.ts';

const base = process.env.BASE_PATH || '/';
const legacyAliases = new Set(Object.keys(legacyPagePaths).map(path => withSiteBase(path, base)));
export default defineConfig({
  site: process.env.SITE_URL || 'http://localhost:4321',
  base,
  output: 'static',
  trailingSlash: 'always',
  devToolbar: { enabled: false },
  integrations: [
    sitemap({ filter: page => !legacyAliases.has(new URL(page).pathname) && new URL(page).pathname !== withSiteBase('/author/', base) }),
    { name: 'obsidian-author-download', hooks: { 'astro:build:done': ({ dir }) => {
      const script = fileURLToPath(new URL('./scripts/author/build-plugin.mjs', import.meta.url));
      execFileSync(process.execPath, [script, fileURLToPath(new URL('author-tools/', dir))], { stdio: 'inherit' });
    } } },
  ],
  markdown: { processor: unified(siteMarkdownOptions(base)) },
});
