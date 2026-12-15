import { expect, test } from '@playwright/test';
import { asUser, drawSignature, useLang } from './helpers';

// Each browser books on its own farm so parallel runs never compete for a plot.
const FARM: Record<string, { space: string; owner: string }> = {
  chromium: { space: 's-ghaf', owner: 'abdulla@waab.ae' },
  firefox: { space: 's-dhaid', owner: 'fatima@waab.ae' },
  webkit: { space: 's-masfout', owner: 'abdulla@waab.ae' },
  'mobile-chrome': { space: 's-nakheel', owner: 'fatima@waab.ae' },
  'mobile-safari': { space: 's-dibba', owner: 'fatima@waab.ae' },
};

test('sign up → book → owner approves → sign → pay → review', async ({ page, browser }, info) => {
  const farm = FARM[info.project.name];
  const name = `E2E ${info.project.name} ${Date.now()}`;
  await useLang(page);

  // 1. A new grower creates an account
  await page.goto('/#/auth?mode=signup');
  await page.locator('form').getByRole('button', { name: /Grower/ }).click();
  await page.getByLabel('Full name').fill(name);
  await page.getByLabel('Phone').fill('+971 50 123 4567');
  await page.getByLabel('Email').fill(`e2e.${info.project.name}.${Date.now()}@example.com`);
  await page.getByLabel('Password').fill('e2e-password-123');
  await page.locator('form').getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/#\/grow/, { timeout: 30_000 }); // password hashing is deliberately slow

  // 2. They pick a free plot and send a booking request
  await page.goto(`/#/grow/space/${farm.space}`);
  const plot = page.locator('button.pchip:not([disabled])').first();
  await plot.click();
  await expect(plot).toHaveClass(/\bon\b/);
  await page.getByRole('button', { name: 'Send booking request' }).click();
  await expect(page.getByText('Request sent. The owner will reply soon.')).toBeVisible();

  // 3. The owner approves it
  const owner = await asUser(browser, farm.owner);
  await owner.page.goto('/#/own/requests');
  const request = owner.page.locator('article, li, tr, .card').filter({ hasText: name }).first();
  await request.getByRole('button', { name: /Approve/ }).click();
  await expect(owner.page.getByText(/✓/).first()).toBeVisible();
  await owner.ctx.close();

  // 4. The grower signs the contract and pays (demo checkout)
  await page.goto('/#/grow/contracts');
  await page.reload();
  await page.getByRole('button', { name: 'Sign contract' }).click();
  await drawSignature(page);
  await page.getByLabel('I have read and agree to the terms').check();
  await page.getByRole('button', { name: 'Sign and continue' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Pay / }).click();
  await expect(page.getByText('Payment received. Your plot is active.')).toBeVisible();
  await expect(page.getByText('Active').first()).toBeVisible();

  // 5. They review the farm
  await page.getByRole('button', { name: 'Rate this farm' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio').nth(3).click(); // 4 stars
  await dialog.locator('textarea').fill('Clean plots and a helpful owner. Tested by Playwright.');
  await dialog.getByRole('button', { name: 'Post review' }).click();
  await expect(page.getByText('Reviewed').first()).toBeVisible();
});

test('language switch flips the whole page between Arabic and English', async ({ page }) => {
  await useLang(page, 'ar');
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('button', { name: 'English' })).toBeVisible();
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('button', { name: 'I want to grow', exact: true })).toBeVisible();
});

test('protected pages send visitors to sign in, and bad passwords get a clear error', async ({ page }) => {
  await useLang(page);
  await page.goto('/#/admin');
  await expect(page).toHaveURL(/#\/auth/);
  await page.getByLabel('Email').fill('maryam@waab.ae');
  await page.getByLabel('Password').fill('wrong-password');
  await page.locator('form').getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('status')).toBeVisible();
  await expect(page).toHaveURL(/#\/auth/);
});
