import { expect, test } from '@playwright/test';

test('a mobile project card enters once and remains steady when revisited', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 385 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/portfolio/');
  const card = page.locator('.project-card').last();
  await expect(card).toHaveClass(/js-card-reveal/);
  await expect(card).not.toHaveClass(/is-visible/);
  await card.scrollIntoViewIfNeeded();
  await expect(card).toHaveClass(/is-visible/);
  await expect(card).toHaveCSS('opacity', '1');
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect(card).not.toBeInViewport();
  await expect(card).toHaveCSS('translate', 'none');
  await card.scrollIntoViewIfNeeded();
  await expect(card).toHaveCSS('opacity', '1');
  expect(await card.evaluate(node => node.getAnimations().length)).toBe(0);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await expect(card).toHaveCSS('opacity', '1');
  await expect(card).toHaveCSS('translate', 'none');
});

test('keyboard return from an alias restores the source card, its size, and scroll', async ({ page }) => {
  await page.goto('/projects/');
  const size = page.getByRole('slider', { name: '项目卡片大小' });
  await size.focus();
  await page.keyboard.press('End');
  const card = page.locator('.project-card').last();
  await card.scrollIntoViewIfNeeded();
  await card.focus();
  await expect(card.locator('.project-copy')).not.toHaveCSS('transform', 'none');
  await expect(card.locator('.project-visual img')).not.toHaveCSS('transform', 'none');
  const before = await page.evaluate(() => scrollY);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/projects\/cats-r4\/$/);
  await page.getByRole('link', { name: /返回作品集/ }).click();
  await expect(page).toHaveURL(/\/portfolio\/$/);
  await expect(size).toHaveValue('600');
  await expect(card).toBeFocused();
  await expect.poll(() => page.evaluate(y => Math.abs(scrollY - y), before)).toBeLessThan(4);
});

test.describe('paper runner input timing', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  for (const input of ['keyboard', 'touch'] as const) {
    test(`${input} input just before landing fires one jump`, async ({ page }) => {
      await page.goto('/');
      const game = page.locator('leo-paper-run');
      await game.scrollIntoViewIfNeeded();
      await page.evaluate(() => customElements.whenDefined('leo-paper-run'));
      await page.clock.install();
      await game.locator('[data-start]').click();
      const canvas = (await game.locator('canvas').boundingBox())!;
      const button = (await game.locator('[data-jump]').boundingBox())!;
      if (input === 'keyboard') await page.keyboard.press('Space');
      else await page.touchscreen.tap(canvas.x + 60, canvas.y + 60);
      await page.clock.runFor(630);
      if (input === 'keyboard') await page.keyboard.press('Space');
      else await page.touchscreen.tap(button.x + button.width / 2, button.y + button.height / 2);
      await page.clock.runFor(180);
      await expect(game).toHaveAttribute('data-jump-state', 'airborne');
      await page.clock.runFor(800);
      await expect(game).toHaveAttribute('data-jump-state', 'grounded');
    });
  }
});
