import { expect, type Page } from '@playwright/test';

export const E2E_PASSWORD = 'e2e-fixture-password'; // test-only, matches tests/e2e/server.py

export async function login(page: Page): Promise<void> {
  await page.goto('/');
  const pw = page.getByLabel('Password');
  const daily = page.getByRole('heading', { name: /DAILY QUESTS/ });
  await expect(pw.or(daily)).toBeVisible();
  if (await pw.isVisible()) {
    await pw.fill(E2E_PASSWORD);
    await page.getByRole('button', { name: 'Enter' }).click();
  }
  await expect(page.getByRole('heading', { name: /DAILY QUESTS/ })).toBeVisible();
}

/** Mutating API call from the page context (carries the session cookie and the CSRF header). */
export async function apiPost(page: Page, path: string, json: unknown): Promise<unknown> {
  return page.evaluate(async ([p, body]) => {
    const r = await fetch(p as string, { method: 'POST', headers: { 'X-System': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return r.json();
  }, [path, json] as const);
}
