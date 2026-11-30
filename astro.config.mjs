import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeRaw from 'rehype-raw';
import { unified } from '@astrojs/markdown-remark';
import { remarkCallouts, remarkMermaid, rehypeSite } from './src/plugins/markdown.ts';

const base = process.env.BASE_PATH || '/';
const legacyAliases = new Set(['/about/', '/projects/'].map(path => `${base.replace(/\/$/, '')}${path}`));
export default defineConfig({
  site: process.env.SITE_URL || 'http://localhost:4321',
  base,
  output: 'static',
  trailingSlash: 'always',
  devToolbar: { enabled: false },
  integrations: [sitemap({ filter: page => !legacyAliases.has(new URL(page).pathname) })],
  markdown: {
    processor: unified({
      remarkPlugins: [remarkCallouts, remarkMermaid, remarkMath],
      rehypePlugins: [rehypeRaw, [rehypeSite, { base }], rehypeKatex],
      shikiConfig: { theme: 'github-light' },
    }),
  },
});
