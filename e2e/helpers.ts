import { expect, test, type Browser, type Page } from '@playwright/test';

export const DEMO_PASSWORD = 'waab-demo-2026';

/** Open the app in a language (default English) before any page script runs. */
export async function useLang(page: Page, lang: 'en' | 'ar' = 'en') {
  await page.addInitScript((l) => localStorage.setItem('waab.lang', l), lang);
}

/** Sign in through the API (works in any language); the session cookie lands in the page's context. */
export async function signIn(page: Page, email: string) {
  const base = test.info().project.use.baseURL!;
  const r = await page.request.post('/api/auth/login', { data: { email, password: DEMO_PASSWORD }, headers: { Origin: base } });
  expect(r.status(), `sign in as ${email}`).toBe(200);
}

export async function asUser(browser: Browser, email: string) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await useLang(page);
  await signIn(page, email);
  await page.goto('/');
  return { ctx, page };
}

/** Draw a short stroke on the signature pad. */
export async function drawSignature(page: Page) {
  const pad = page.locator('canvas').first();
  await pad.scrollIntoViewIfNeeded();
  const box = (await pad.boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + 20, y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(box.x + 20 + i * 18, y + (i % 2 ? -12 : 12));
  await page.mouse.up();
}
