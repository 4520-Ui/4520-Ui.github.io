import { expect, test } from '@playwright/test';

for (const viewport of [
  { width: 390, height: 844 },
  { width: 767, height: 900 },
  { width: 640, height: 360 },
]) {
  test(`mobile menu visibly covers the viewport and exposes clickable links at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    const toggle = page.locator('.menu-toggle');
    const menu = page.locator('#mobile-menu');
    await expect(toggle).toHaveAccessibleName('打开导航菜单');
    await expect(menu).toBeHidden();
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(toggle).toHaveAccessibleName('关闭导航菜单');
    await expect(menu).toHaveCSS('opacity', '1');
    await expect.poll(async () => (await menu.boundingBox())?.height).toBeGreaterThanOrEqual(viewport.height);

    const records = menu.getByRole('link', { name: '记录', exact: true });
    await records.scrollIntoViewIfNeeded();
    await expect.poll(() => records.evaluate(link => {
      const rect = link.getBoundingClientRect();
      const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      return link.contains(hit);
    })).toBe(true);

    await page.getByRole('button', { name: '关闭导航菜单' }).click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(menu).toBeHidden();
    await toggle.click();
    await page.keyboard.press('Escape');
    await expect(toggle).toBeFocused();
    await expect(menu).toBeHidden();
    await toggle.click();
    await records.click();
    await expect(page).toHaveURL(/\/notes\/$/);
    await expect(page.locator('.menu-toggle')).toHaveAttribute('aria-expanded', 'false');
  });
}
