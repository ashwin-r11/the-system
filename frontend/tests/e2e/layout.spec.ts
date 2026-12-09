import { expect, test } from '@playwright/test';
import { login } from './fixtures';

const PAGES = ['/', '/quests', '/map', '/chronicle', '/settings', '/more', '/dev/type'];

test.describe('layout on every device project', () => {
  test.beforeEach(async ({ page }) => login(page));

  for (const path of PAGES) {
    test(`no horizontal scroll and 44 px targets on ${path}`, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      const { scrollWidth, clientWidth } = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
      expect(scrollWidth, 'horizontal overflow').toBeLessThanOrEqual(clientWidth);
      const small = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('button, a[href], [role="tab"], input[type="checkbox"]')]
          .filter((el) => {
            const r = el.getBoundingClientRect();
            const visible = r.width > 1 && r.height > 1 && getComputedStyle(el).visibility !== 'hidden';
            // Chip-style hint buttons inside the quick-log are allowed at 32 px (secondary, never the only route).
            return visible && !el.closest('[aria-label="Debug overlay"]') && (r.width < 44 || r.height < 44) && !el.matches('[data-small-ok]');
          })
          .map((el) => `${el.tagName} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40)}" ${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`));
      expect(small, 'tap targets under 44 px').toEqual([]);
    });
  }

  test('first daily quest is visible without scrolling, screenshot', async ({ page }, info) => {
    await page.goto('/');
    const first = page.locator('#daily-h').locator('xpath=ancestor::section[1]').locator('li button').first();
    await expect(first).toBeInViewport();
    await page.screenshot({ path: info.outputPath(`status-${info.project.name}.png`), fullPage: false });
  });

  test('no console errors on the Status Window', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    expect(errors).toEqual([]);
  });
});
