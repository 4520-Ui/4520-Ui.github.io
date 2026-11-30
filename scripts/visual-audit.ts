import { chromium, expect } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const baseURL = process.env.E2E_BASE_URL || 'http://127.0.0.1:4323';
const round = process.argv[2] || 'round1';
if (!/^[a-z0-9-]+$/i.test(round)) throw new Error('Use a simple round name.');
const directory = path.resolve('docs/screenshots/redesign', round);
await mkdir(directory, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH } : {}),
});
const records: unknown[] = [];
try {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport, baseURL, locale: 'zh-CN', reducedMotion: 'reduce' });
    const page = await context.newPage();
    const routes = process.env.VISUAL_QUICK === '1' ? ['/'] : ['/', '/portfolio/', '/aboutme/', '/notes/', '/notes/public-notes/', '/notes/codex-obsidian/', '/notes/mattpocock-skills/', '/notes/codex-overdefense/', '/contact/'];
    for (const route of routes) {
      await page.goto(route);
      await page.evaluate(() => document.fonts.ready);
      const name = route === '/' ? 'home' : route.replaceAll('/', '-').replace(/^-|-$/g, '');
      // A full-page screenshot does not trigger lazy images outside the viewport.
      let decodedImages = 0;
      for (const picture of await page.locator('img').all()) {
        if (!await picture.isVisible()) continue;
        await picture.scrollIntoViewIfNeeded();
        await expect.poll(() => picture.evaluate(node => (node as HTMLImageElement).complete && (node as HTMLImageElement).naturalWidth > 0), { message: `Image failed on ${route}` }).toBe(true);
        await picture.evaluate(node => (node as HTMLImageElement).decode());
        decodedImages++;
      }
      await page.locator('footer').scrollIntoViewIfNeeded();
      await page.waitForTimeout(250);
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      await page.screenshot({ path: path.join(directory, `${name}-${viewport.width}-full.jpg`), fullPage: true, type: 'jpeg', quality: 86 });
      if (route === '/') {
        await page.screenshot({ path: path.join(directory, `home-${viewport.width}-top.png`) });
        await page.locator('.experience').screenshot({ path: path.join(directory, `experience-${viewport.width}.png`), style: '.site-header { position: static !important; opacity: 0 !important; } .skip-link { opacity: 0 !important; }' });
        const details = page.locator('.experience-more').first();
        await details.locator('summary').focus();
        await page.keyboard.press('Enter');
        await expect(details).toHaveAttribute('open', '');
        await page.keyboard.press('Enter');
        await expect(details).not.toHaveAttribute('open', '');
        await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      }
      if (route === '/aboutme/') {
        await page.locator('.about-visual-intro').screenshot({ path: path.join(directory, `about-mantra-${viewport.width}.png`), style: '.site-header { position: static !important; opacity: 0 !important; } .skip-link { opacity: 0 !important; }' });
        // Hide the fixed navigation only in the component crop; full-page captures retain it.
        await page.locator('.interest-intro').screenshot({ path: path.join(directory, `interest-intro-${viewport.width}.png`), style: '.site-header { position: static !important; opacity: 0 !important; } .skip-link { opacity: 0 !important; }' });
        await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      }
      records.push({ route, viewport, decodedImages, ...(await page.evaluate(() => {
        const heading = document.querySelector('main h1')!;
        const rect = heading.getBoundingClientRect();
        return {
          documentWidth: document.documentElement.scrollWidth,
          heading: { text: heading.textContent, font: getComputedStyle(heading).fontFamily, size: getComputedStyle(heading).fontSize, x: rect.x, y: rect.y, width: rect.width, height: rect.height },
          overflow: [...document.querySelectorAll<HTMLElement>('main *')].filter(node => {
            if (node.getBoundingClientRect().right <= innerWidth + 1) return false;
            // Long code lines and tables are intentionally scrollable on phones.
            return !node.closest('pre, .prose table, .katex-display');
          }).slice(0, 8).map(node => ({ tag: node.tagName, class: node.className })),
        };
      })) });
    }
    await page.goto('/');
    const game = page.locator('leo-paper-run');
    await game.scrollIntoViewIfNeeded();
    await page.clock.install();
    await game.locator('[data-start]').click();
    await page.clock.runFor(viewport.width < 640 ? 2600 : 4800);
    await page.keyboard.press('Space');
    await page.clock.runFor(48);
    await game.screenshot({ path: path.join(directory, `runner-${viewport.width}.png`) });
    await context.close();
  }
  await writeFile(path.join(directory, 'measurements.json'), `${JSON.stringify(records, null, 2)}\n`);
  console.log(`Saved ${records.length} page inspections and three live game views in ${directory}`);
} finally { await browser.close(); }
