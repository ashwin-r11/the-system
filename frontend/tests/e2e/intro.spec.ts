import { expect, test } from '@playwright/test';
import { login } from './fixtures';

/** The first-login intro. The shared e2e server is already onboarded, so this test stubs the status as
 * "not onboarded" and stubs the final POST; the backend side is covered by backend/tests/test_onboarding.py. */
test('intro asks the questions and opens the Status Window', async ({ page }) => {
  test.setTimeout(120_000); // the typewriter is deliberately slow
  await login(page);
  let finished = false;
  let posted: Record<string, unknown> | null = null;
  await page.route('**/api/status', async (route) => {
    const res = await route.fetch();
    const body = await res.json();
    await route.fulfill({ response: res, json: { ...body, onboarded: finished } });
  });
  await page.route('**/api/onboarding', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    posted = route.request().postDataJSON();
    finished = true;
    const status = await (await page.request.get('/api/status')).json();
    await route.fulfill({ json: { status: { ...status, onboarded: true } } });
  });
  await page.reload();

  const box = page.locator('.dlg').last();
  const say = async (re: RegExp) => {
    await expect(box).toContainText(re);
    await expect(page.locator('.dlg-arrow')).toBeVisible(); // ▼ shows once the line is fully typed
    await page.keyboard.press('Enter');
  };
  await say(/…/);
  await say(/new light on the map/);
  await say(/keeper of the System/);
  await say(/small daily quests/);
  await say(/a few things first/);
  await page.getByLabel('Name').fill('Robin');
  await page.getByRole('button', { name: 'OK' }).click();
  await say(/Robin… I'll write that down/);
  await page.getByRole('menuitem', { name: /Scholar/ }).click();
  await page.getByRole('button', { name: 'Skip' }).click();
  await page.getByRole('menuitem', { name: /Yes, that's right/ }).click();
  await page.getByRole('menuitem', { name: '8 hours' }).click();
  await page.getByRole('menuitem', { name: '2 hours' }).click();
  await say(/Pick the ones you'll take on/);
  await page.getByRole('checkbox', { name: /Capture/ }).click();
  await page.getByRole('button', { name: /Done/ }).click();
  await page.getByLabel('Main goal').fill('Run a 10K');
  await page.getByRole('button', { name: 'OK' }).click();
  await page.getByRole('menuitem', { name: 'In 3 months' }).click();
  await page.getByRole('menuitem', { name: 'One quest at a time.' }).click();
  await page.getByRole('menuitem', { name: '€' }).click();
  await expect(box).toContainText(/Robin the Scholar\. 9 daily quests, and one main quest: Run a 10K/);
  await page.getByRole('menuitem', { name: /open the record/ }).click();
  await say(/Level 0\. Unranked\. Unawakened/);
  await say(/50 XP of quests/);

  await expect(page.getByRole('heading', { name: /DAILY QUESTS/ })).toBeVisible();
  expect(posted).toMatchObject({ name: 'Robin', hero_class: 'Scholar', sleep_hours: 8, deep_minutes: 120, goal: 'Run a 10K', goal_months: 3, currency: '€' });
  expect((posted as unknown as { dailies: string[] }).dailies).not.toContain('d_atom');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
