import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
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
  integrations: [sitemap({ filter: page => !legacyAliases.has(new URL(page).pathname) })],
  markdown: { processor: unified(siteMarkdownOptions(base)) },
});
