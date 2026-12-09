import { expect, test } from '@playwright/test';
import { apiPost, login } from './fixtures';

test('fresh start, Awakening, sleep → HP, persistence', async ({ page }) => {
  await login(page);
  // Every project starts from a clean hero (New Game takes a backup first).
  const r = (await apiPost(page, '/api/data/new-game', { confirm: 'NEW GAME' })) as { ok: boolean };
  expect(r.ok).toBe(true);
  await page.reload();

  // Fresh-start rule: Level 0, Unranked, Unawakened, every stat at 0.
  const hero = page.getByRole('region', { name: 'Hero' });
  await expect(hero.getByText('00', { exact: true })).toBeVisible();
  await expect(hero.getByLabel('Unranked')).toBeVisible();
  await expect(hero.getByText('Unawakened')).toBeVisible();
  for (const code of ['STR', 'AGI', 'VIT', 'INT', 'FOC', 'CHA']) {
    await expect(page.getByRole('progressbar', { name: `${code} progress` })).toHaveAttribute('aria-valuenow', '0');
  }

  // One tap completes a daily, with XP feedback well inside 300 ms.
  const quest = page.getByRole('button', { name: /^Complete / }).first();
  const firstDone = page.waitForResponse((r) => r.url().includes('/complete'));
  const ms = await quest.evaluate((btn) => new Promise<number>((resolve) => {
    const t0 = performance.now();
    const mo = new MutationObserver(() => {
      if (btn.parentElement?.querySelector('.anim-float')) { mo.disconnect(); resolve(performance.now() - t0); }
    });
    mo.observe(btn.parentElement as Node, { subtree: true, childList: true, attributes: true });
    (btn as HTMLButtonElement).click();
  }));
  expect(ms).toBeLessThan(300);
  await firstDone;
  await page.waitForTimeout(300);

  // Keep clearing dailies until Awakening plays (it needs 50 XP).
  const dialog = page.getByRole('dialog');
  for (let i = 0; i < 10; i++) {
    if (await dialog.isVisible()) {
      const name = await dialog.getAttribute('aria-label');
      if (name === 'Awakening') break;
      await page.keyboard.press('Escape');
      continue;
    }
    const next = page.getByRole('button', { name: /^Complete / }).first();
    if (!(await next.isVisible())) break;
    await Promise.all([page.waitForResponse((r) => r.url().includes('/complete')), next.click()]);
    await page.waitForTimeout(300);
  }
  await expect(page.getByRole('dialog', { name: 'Awakening' })).toBeVisible();
  while (await dialog.isVisible()) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(100);
  }
  await expect(page.getByRole('region', { name: 'Hero' }).getByLabel('Rank E')).toBeVisible();

  // sleep 7.5 updates HP immediately.
  await page.getByRole('button', { name: /Quick log/ }).click();
  await page.getByLabel('Command').fill('sleep 7.5');
  await page.getByLabel('Command').press('Enter');
  await expect(page.getByRole('dialog', { name: 'Quick log' }).getByText('[ SYSTEM ] Sleep logged: 7.5 h.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('progressbar', { name: 'HP' })).toHaveAttribute('aria-valuenow', '96');

  // A reload (fresh fetch from the server) keeps everything.
  await page.reload();
  await expect(page.getByRole('progressbar', { name: 'HP' })).toHaveAttribute('aria-valuenow', '96');
  await expect(page.getByRole('region', { name: 'Hero' }).getByLabel('Rank E')).toBeVisible();
});

test('debug overlay and moment preview', async ({ page }) => {
  await login(page);
  await page.goto('/?debug=1');
  const overlay = page.getByRole('complementary', { name: 'Debug overlay' });
  await expect(overlay).toBeVisible();
  await overlay.getByRole('button', { name: 'Preview level-up' }).click();
  await expect(page.getByRole('dialog', { name: 'Level up to 5' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.goto('/?debug=0');
  await expect(overlay).toHaveCount(0);
});
