import { test, expect, type Locator, type Page } from '@playwright/test';

const routes = ['/', '/portfolio/', '/aboutme/', '/contact/', '/notes/', '/notes/knowledge/', '/notes/journal/', '/notes/public-notes/', '/notes/a-place-to-grow/', '/notes/codex-obsidian/', '/notes/mattpocock-skills/', '/notes/codex-overdefense/', '/projects/riscv-pipeline/', '/projects/cats-r4/', '/about/', '/projects/'];
const runnerKey = 'leo.paper-run.v1';
async function settleFonts(page: Page) { await page.evaluate(() => document.fonts.ready); }
async function openRunner(page: Page) {
  await page.goto('/');
  await page.evaluate(() => customElements.whenDefined('leo-paper-run'));
  const game = page.locator('leo-paper-run');
  await game.scrollIntoViewIfNeeded();
  return game;
}
async function gameNumber(game: Locator, selector: string) {
  return Number(((await game.locator(selector).textContent()) || '').replace(/[^\d]/g, ''));
}

for (const viewport of [{ width: 1440, height: 900 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
  test(`routes, resources and document width at ${viewport.width}px`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize(viewport);
    const errors: string[] = [], failedResources: string[] = [];
    const origin = new URL(test.info().project.use.baseURL || 'http://127.0.0.1:4321').origin;
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('response', response => { if (response.status() >= 400 && response.url().startsWith(origin)) failedResources.push(`${response.status()} ${response.url()}`); });
    for (const route of routes) {
      expect((await page.goto(route))?.status(), route).toBe(200);
      await expect(page.locator('main h1'), route).toHaveCount(1);
      await settleFonts(page);
      const size = await page.evaluate(() => ({ document: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
      expect(size.document, `${route}: document overflow`).toBeLessThanOrEqual(viewport.width + 1);
      expect(size.body, `${route}: body overflow`).toBeLessThanOrEqual(viewport.width + 1);
      for (const image of await page.locator('img').all()) {
        if (!await image.isVisible()) continue;
        await image.scrollIntoViewIfNeeded();
        await expect.poll(() => image.evaluate(node => (node as HTMLImageElement).complete && (node as HTMLImageElement).naturalWidth > 0), { message: `Image failed on ${route}` }).toBe(true);
      }
    }
    expect(failedResources).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('desktop navigation exposes four sections and removes the legacy games and levels', async ({ page }) => {
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: '主导航', exact: true });
  await expect(nav.getByRole('link')).toHaveCount(4);
  for (const [label, path] of [['作品集', '/portfolio/'], ['记录', '/notes/'], ['关于我', '/aboutme/'], ['首页', '/']]) {
    await nav.getByRole('link', { name: label, exact: true }).click();
    expect(new URL(page.url()).pathname).toBe(path);
    await expect(page.locator('main h1')).toBeVisible();
  }
  await expect(page.locator('leo-pong, leo-brick, [data-xp-rate], [data-xp-level]')).toHaveCount(0);
});

test('mobile navigation traps focus, closes with Escape and reaches records', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const toggle = page.locator('.menu-toggle'), links = page.locator('#mobile-menu a');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('body')).toHaveClass(/menu-open/);
  await expect(links.last()).toBeVisible();
  await toggle.focus();
  await page.keyboard.press('Shift+Tab');
  await expect(links.last()).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(toggle).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('body')).not.toHaveClass(/menu-open/);
  await expect(toggle).toBeFocused();
  await toggle.click();
  await page.locator('.mobile-nav').getByRole('link', { name: '记录', exact: true }).click();
  await expect(page).toHaveURL(/\/notes\/$/);
});

test('runner waits for explicit start and follows the introduction and skills', async ({ page }) => {
  await page.clock.install();
  const game = await openRunner(page);
  await expect(game).toHaveAttribute('data-state', 'idle');
  expect(await game.evaluate(node => {
    const main = document.querySelector('main')!, title = main.querySelector('h1')!;
    const skills = Array.from(main.querySelectorAll('h2')).find(heading => heading.textContent?.includes('技能'));
    return !!(title.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) && !!skills && !!(skills.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING);
  })).toBe(true);
  await page.clock.runFor(5_000);
  await expect(game).toHaveAttribute('data-state', 'idle');
  expect(await gameNumber(game, '[data-score]')).toBe(0);
});

test('runner sprite is fetched when visitors reach the game', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const game = page.locator('leo-paper-run');
  const sprite = new URL((await game.getAttribute('data-sprite'))!, page.url()).href;
  const loaded = () => page.evaluate(url => performance.getEntriesByName(url, 'resource').length, sprite);
  expect(await loaded()).toBe(0);
  await game.scrollIntoViewIfNeeded();
  await expect.poll(loaded).toBeGreaterThan(0);
});

test('runner accepts a focused jump and pauses without advancing the score', async ({ page }) => {
  await page.clock.install();
  const game = await openRunner(page);
  await game.locator('[data-start]').click();
  await expect(game).toHaveAttribute('data-state', 'playing');
  await page.clock.runFor(150);
  await game.locator('canvas').focus();
  await page.keyboard.press('Space');
  await page.clock.runFor(32);
  await expect(game).toHaveAttribute('data-jump-state', 'airborne');
  await page.clock.runFor(150);
  expect(await gameNumber(game, '[data-score]')).toBeGreaterThan(0);
  await game.locator('[data-pause]').click();
  await expect(game).toHaveAttribute('data-state', 'paused');
  const score = await gameNumber(game, '[data-score]');
  await page.clock.runFor(2_000);
  expect(await gameNumber(game, '[data-score]')).toBe(score);
  await game.locator('[data-start]').click();
  await expect(game).toHaveAttribute('data-state', 'playing');
  await page.keyboard.press('Escape');
  await expect(game).toHaveAttribute('data-state', 'paused');
});

test('natural collision ends a run, retry resets it and the best survives reload', async ({ page }) => {
  await page.clock.install();
  const game = await openRunner(page);
  await game.locator('[data-start]').click();
  // Real animation frames reach an ordinary obstacle; no collision state is altered.
  await page.clock.runFor(12_000);
  await expect(game).toHaveAttribute('data-state', 'over');
  const result = await gameNumber(game, '[data-score]');
  expect(result).toBeGreaterThan(0);
  expect(await gameNumber(game, '[data-best]')).toBe(result);
  await expect.poll(() => page.evaluate(key => JSON.parse(localStorage.getItem(key) || 'null')?.best, runnerKey)).toBe(result);
  await game.locator('[data-restart]').click();
  await expect(game).toHaveAttribute('data-state', 'playing');
  expect(await gameNumber(game, '[data-score]')).toBe(0);
  expect(await gameNumber(game, '[data-best]')).toBe(result);
  await page.reload();
  await expect(game).toHaveAttribute('data-state', 'idle');
  expect(await gameNumber(game, '[data-best]')).toBe(result);
});

test('a lower run finishing later cannot overwrite a better record from another tab', async ({ page, context }) => {
  await page.addInitScript(() => window.addEventListener('storage', event => event.stopImmediatePropagation(), true));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install();
  const earlier = await openRunner(page);
  await earlier.locator('[data-start]').click();
  await page.clock.runFor(300);
  await earlier.locator('[data-pause]').click();

  const other = await context.newPage();
  await other.setViewportSize({ width: 1440, height: 900 });
  await other.bringToFront();
  await other.clock.install();
  const later = await openRunner(other);
  await later.locator('[data-start]').click();
  await other.clock.runFor(12_000);
  await expect(later).toHaveAttribute('data-state', 'over');
  const best = await gameNumber(later, '[data-score]');
  await expect.poll(() => other.evaluate(key => JSON.parse(localStorage.getItem(key) || 'null')?.best, runnerKey)).toBe(best);
  await other.close();

  await page.bringToFront();
  await earlier.locator('[data-start]').click();
  await page.clock.runFor(12_000);
  await expect(earlier).toHaveAttribute('data-state', 'over');
  await expect(earlier.locator('[data-status]')).toContainText(`最佳 ${best} 分`);
  expect(await gameNumber(earlier, '[data-score]')).toBeLessThan(best);
  expect(await gameNumber(earlier, '[data-best]')).toBe(best);
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key) || 'null')?.best, runnerKey)).toBe(best);
});

test('runner pauses offscreen and when the mobile menu opens', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install();
  const game = await openRunner(page);
  await game.locator('[data-start]').click();
  await expect(game).toHaveAttribute('data-state', 'playing');
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect(game).toHaveAttribute('data-state', 'paused');
  await game.scrollIntoViewIfNeeded();
  await game.locator('[data-start]').click();
  await expect(game).toHaveAttribute('data-state', 'playing');
  const toggle = page.locator('.menu-toggle');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(game).toHaveAttribute('data-state', 'paused');
  await toggle.focus();
  for (const key of ['w', 's', 'a', 'd']) await page.keyboard.press(key);
  await expect(game).toHaveAttribute('data-state', 'paused');
  await expect(toggle).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
});

test('runner preserves modified shortcuts, handled events and keyboard actions elsewhere', async ({ page }) => {
  await page.clock.install();
  const game = await openRunner(page);
  await game.locator('[data-start]').click();
  const canvas = game.locator('canvas');
  await canvas.focus();
  expect(await canvas.evaluate(node => ['ctrlKey', 'metaKey', 'altKey'].map(modifier => {
    const event = new KeyboardEvent('keydown', { code: 'Space', key: ' ', [modifier]: true, bubbles: true, cancelable: true });
    node.dispatchEvent(event);
    return event.defaultPrevented;
  }))).toEqual([false, false, false]);
  await expect(game).toHaveAttribute('data-jump-state', 'grounded');
  await canvas.evaluate(node => {
    const event = new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true });
    event.preventDefault(); node.dispatchEvent(event);
  });
  await expect(game).toHaveAttribute('data-jump-state', 'grounded');
  const link = page.getByRole('navigation', { name: '主导航', exact: true }).getByRole('link', { name: '首页', exact: true });
  await link.focus();
  expect(await link.evaluate(node => {
    const event = new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true });
    node.dispatchEvent(event); return event.defaultPrevented;
  })).toBe(false);
  await expect(game).toHaveAttribute('data-jump-state', 'grounded');
});

test('touch users can start, jump and pause the paper run', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, baseURL: test.info().project.use.baseURL });
  const page = await context.newPage();
  await page.clock.install();
  const game = await openRunner(page);
  await game.locator('[data-start]').tap();
  await expect(game).toHaveAttribute('data-state', 'playing');
  await game.locator('canvas').tap();
  await page.clock.runFor(32);
  await expect(game).toHaveAttribute('data-jump-state', 'airborne');
  await game.locator('[data-pause]').tap();
  await expect(game).toHaveAttribute('data-state', 'paused');
  await context.close();
});

test('legacy experience cannot restore the old theme or global level UI', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('leo.play-progress.v1', JSON.stringify({ level: 99, xp: 9999, theme: 5, pongLevel: 20, brickLevel: 20 })));
  await page.goto('/');
  const ink = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ink').trim());
  expect(ink).not.toBe('');
  await expect(page.locator('[data-xp-rate], [data-xp-level], leo-pong, leo-brick')).toHaveCount(0);
  await page.goto('/notes/');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ink').trim())).toBe(ink);
});

test('resizing an active run pauses it and preserves the current attempt', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install();
  const game = await openRunner(page);
  await game.locator('[data-start]').click();
  await page.clock.runFor(240);
  const previous = await gameNumber(game, '[data-score]');
  expect(previous).toBeGreaterThan(0);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.clock.runFor(32);
  await expect(game).toHaveAttribute('data-state', 'paused');
  expect(await gameNumber(game, '[data-score]')).toBeGreaterThanOrEqual(previous);
  const paused = await gameNumber(game, '[data-score]');
  await page.clock.runFor(1000);
  expect(await gameNumber(game, '[data-score]')).toBe(paused);
  await game.locator('[data-start]').click();
  await expect(game).toHaveAttribute('data-state', 'playing');
  await page.clock.runFor(32);
  expect(await gameNumber(game, '[data-score]')).toBeGreaterThanOrEqual(paused);
});

test('project size control works and a project can be opened with the keyboard', async ({ page }) => {
  await page.goto('/portfolio/');
  const card = page.locator('.project-library-grid .project-card').first();
  await card.scrollIntoViewIfNeeded();
  const before = (await card.boundingBox())!.width;
  await page.getByRole('slider', { name: '项目卡片大小' }).focus();
  await page.keyboard.press('End');
  await expect.poll(async () => (await card.boundingBox())!.width).toBeGreaterThan(before);
  await card.focus(); await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/projects\/riscv-pipeline\/$/);
  await expect(page.locator('main h1')).toContainText('RISC-V');
  await page.getByRole('link', { name: /返回作品集/ }).click();
  await expect(page).toHaveURL(/\/portfolio\/$/);
});

test('project return restores the list position while main navigation starts at the top', async ({ page }) => {
  await page.goto('/portfolio/'); await settleFonts(page);
  const card = page.locator('.project-library-grid .project-card').first();
  await page.evaluate(() => window.scrollTo({ top: 160, behavior: 'instant' }));
  const previousY = await page.evaluate(() => scrollY);
  expect(previousY).toBeGreaterThan(0);
  await card.click();
  await expect(page).toHaveURL(/\/projects\/riscv-pipeline\/$/);
  await page.getByRole('link', { name: /返回作品集/ }).click();
  await expect(page).toHaveURL(/\/portfolio\/$/);
  await expect.poll(async () => Math.abs(await page.evaluate(() => scrollY) - previousY)).toBeLessThan(4);
  await card.click();
  await page.getByRole('navigation', { name: '主导航', exact: true }).getByRole('link', { name: '作品集', exact: true }).click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
});

test('about journey, combined filters and size control preserve real interests', async ({ page }) => {
  await page.goto('/aboutme/');
  for (const [label, id] of [['看看作品墙', 'works-wall-title'], ['翻翻我的书架', 'books-wall-title']]) {
    const entry = page.getByRole('link', { name: label, exact: true });
    await entry.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`#${id}$`));
    await expect(page.locator(`#${id}`)).toBeInViewport();
  }
  await page.getByRole('button', { name: '切换到阅读旅程' }).click();
  await expect(page.locator('#journey-reading')).toBeVisible();
  await expect(page.locator('#journey-stories')).toBeHidden();
  const filters = page.getByRole('group', { name: '筛选兴趣' });
  await filters.getByRole('button', { name: '运动', exact: true }).click();
  await expect(page.locator('[data-interest-category]:visible')).toHaveCount(1);
  await filters.getByRole('button', { name: '阅读', exact: true }).click();
  await expect(page.locator('[data-interest-category]:visible')).toHaveCount(2);
  await filters.getByRole('button', { name: '全部', exact: true }).click();
  await expect(page.locator('[data-interest-category]:visible')).toHaveCount(4);
  const card = page.locator('.interest-library-card').first();
  await card.scrollIntoViewIfNeeded();
  const before = (await card.boundingBox())!.width;
  await page.getByRole('slider', { name: '兴趣卡片大小' }).focus(); await page.keyboard.press('End');
  await expect.poll(async () => (await card.boundingBox())!.width).toBeGreaterThan(before);
  await expect(page.locator('.favorite-card')).toHaveCount(35);
  await expect(page.locator('[data-favorite-grid="works"] .favorite-card')).toHaveCount(22);
  await expect(page.locator('[data-favorite-grid="books"] .favorite-card')).toHaveCount(13);
  await expect(page.locator('.favorite-card-art img')).toHaveCount(35);
  const favoriteFilters = page.getByRole('group', { name: '筛选作品' });
  await favoriteFilters.getByRole('button', { name: '游戏', exact: true }).click();
  await expect(page.locator('.favorite-card:visible')).toHaveCount(3);
  await favoriteFilters.getByRole('button', { name: '书籍', exact: true }).click();
  await expect(page.locator('.favorite-card:visible')).toHaveCount(13);
  await expect(page.locator('#works-wall-title')).toBeHidden();
  await expect(page.locator('#books-wall-title')).toBeVisible();
  await expect(page.locator('[data-favorite-result]')).toHaveText('书籍共 13 项');
  const worksLink = page.getByRole('link', { name: '看看作品墙', exact: true });
  await worksLink.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#works-wall-title')).toBeInViewport();
  await expect(page.locator('.favorite-card:visible')).toHaveCount(35);
  await favoriteFilters.getByRole('button', { name: '全部', exact: true }).click();
  const worksCard = page.locator('[data-favorite-grid="works"] .favorite-card').first();
  const worksBefore = (await worksCard.boundingBox())!.width;
  await page.getByRole('slider', { name: '动画与游戏卡片大小' }).focus(); await page.keyboard.press('End');
  await expect.poll(async () => (await worksCard.boundingBox())!.width).toBeGreaterThan(worksBefore);
  await expect(page.getByRole('heading', { name: '动画与游戏' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '我喜欢读的书' })).toBeVisible();
  await expect(page.locator('.quiet-awards')).toContainText('角落档案');
});

test('public identity and project notes stay within the approved boundary', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('body')).toContainText('Evan Wu');
  await expect(page.locator('body')).not.toContainText('吉林大学');
  await expect(page.locator('body')).not.toContainText('FPT');
  await page.goto('/projects/cats-r4/');
  await expect(page.locator('main h1')).toContainText('CATS-R4');
  await expect(page.locator('body')).not.toContainText('FPT');
  await page.goto('/notes/codex-obsidian/');
  await expect(page.locator('main h1')).toContainText('Obsidian');
});

test('contact copy and public destinations remain correct', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/contact/');
  await expect(page.locator('.email-address')).toHaveAttribute('href', 'mailto:whystop0909@gmail.com');
  await expect(page.locator('.social-contact')).toHaveAttribute('href', 'https://github.com/4520-Ui');
  await page.getByRole('button', { name: '复制邮箱' }).click();
  await expect(page.locator('.copy-feedback')).toContainText('邮箱已复制');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('whystop0909@gmail.com');
});

test('public notes preserve Chinese anchors and two-way links', async ({ page }) => {
  await page.goto('/notes/public-notes/');
  const anchor = page.getByRole('navigation', { name: '文章目录' }).locator('a').first();
  const href = await anchor.getAttribute('href'); expect(href).toMatch(/^#.+/);
  await anchor.click();
  expect(decodeURIComponent(new URL(page.url()).hash)).toBe(decodeURIComponent(href!));
  await expect(page.locator('.article-relations')).toContainText('这些笔记引用了本页');
  await page.locator('.article-relations a[href$="/notes/a-place-to-grow/"]').first().click();
  await expect(page).toHaveURL(/\/notes\/a-place-to-grow\/$/);
});

test('mobile visitors can read the whole name, reach projects, and open a long note directory', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto('/');
  await settleFonts(page);
  const name = await page.locator('.hero-name').boundingBox();
  expect(name!.x + name!.width).toBeLessThanOrEqual(320);
  await page.getByRole('button', { name: '打开导航菜单' }).click();
  const current = page.locator('.mobile-nav [aria-current="page"]');
  const contrast = await current.evaluate(link => {
    const brightness = (color: string) => color.match(/\d+/g)!.slice(0, 3).map(Number).map(component => {
      const channel = component / 255;
      return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
    }).reduce((sum, value, index) => sum + value * [.2126, .7152, .0722][index]!, 0);
    const values = [brightness(getComputedStyle(link).color), brightness(getComputedStyle(link.closest('.mobile-menu')!).backgroundColor)];
    return (Math.max(...values) + .05) / (Math.min(...values) + .05);
  });
  expect(contrast).toBeGreaterThanOrEqual(3);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/portfolio/');
  const projects = page.locator('.project-card');
  for (const title of [/RISC-V 五级流水线 CPU/, /CATS-R4 架构整理/]) {
    await expect(projects.filter({ hasText: title })).toHaveCount(1);
    await expect(projects.filter({ hasText: title })).toBeInViewport();
  }

  await page.goto('/notes/codex-obsidian/');
  const directory = page.locator('.toc-inner');
  await expect(directory).toHaveJSProperty('open', false);
  await expect(page.locator('.prose > *').first()).toBeInViewport();
  await directory.locator('summary').click();
  const destination = directory.locator('a').first();
  const id = decodeURIComponent((await destination.getAttribute('href'))!.slice(1));
  await destination.click();
  expect(decodeURIComponent(new URL(page.url()).hash)).toBe(`#${id}`);
  await expect(page.locator('.prose h2').first()).toBeInViewport();
});

test('reduced motion keeps editorial content readable and leaves the game idle', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const route of ['/', '/portfolio/', '/aboutme/', '/notes/public-notes/']) {
    await page.goto(route); await settleFonts(page);
    const styles = await page.locator('[data-reveal]').evaluateAll(nodes => nodes.map(node => ({ opacity: getComputedStyle(node).opacity, visibility: getComputedStyle(node).visibility })));
    expect(styles.every(style => Number(style.opacity) > 0 && style.visibility !== 'hidden'), route).toBe(true);
    await expect(page.locator('main h1')).toBeVisible();
  }
  await page.goto('/');
  await expect(page.locator('leo-paper-run')).toHaveAttribute('data-state', 'idle');
});

test('keyboard focus is visible and the custom 404 offers a way home', async ({ page }) => {
  await page.goto('/portfolio/');
  const link = page.getByRole('navigation', { name: '主导航', exact: true }).getByRole('link', { name: '首页', exact: true });
  await link.focus();
  expect(await link.evaluate(node => {
    const s = getComputedStyle(node); return (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none';
  })).toBe(true);
  expect((await page.goto('/not-a-real-page/'))?.status()).toBe(404);
  await expect(page.locator('main')).toContainText('404');
  const home = page.locator('main a[href="/"]').first();
  await expect(home).toBeVisible(); await home.click();
  await expect(page).toHaveURL(/\/$/);
});
