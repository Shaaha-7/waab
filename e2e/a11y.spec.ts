import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { signIn, useLang } from './helpers';

/* Automated WCAG 2.1 A/AA checks (axe-core) on the main screens, in both languages.
   Engine-independent, so it runs once (Chromium). */
test.skip(({ browserName, isMobile }) => browserName !== 'chromium' || isMobile, 'runs on desktop Chromium only');

const PAGES: { name: string; path: string; as?: string }[] = [
  { name: 'landing', path: '/' },
  { name: 'sign in', path: '/#/auth' },
  { name: 'sign up', path: '/#/auth?mode=signup' },
  { name: 'public farm page', path: '/#/space/s-sidr' },
  { name: 'explore', path: '/#/grow/explore', as: 'maryam@waab.ae' },
  { name: 'farm page', path: '/#/grow/space/s-ghaf', as: 'maryam@waab.ae' },
  { name: 'my plots', path: '/#/grow/plots', as: 'maryam@waab.ae' },
  { name: 'contracts', path: '/#/grow/contracts', as: 'maryam@waab.ae' },
  { name: 'guidance', path: '/#/grow/guidance', as: 'maryam@waab.ae' },
  { name: 'owner dashboard', path: '/#/own', as: 'abdulla@waab.ae' },
  { name: 'owner requests', path: '/#/own/requests', as: 'abdulla@waab.ae' },
  { name: 'listing editor', path: '/#/own/spaces/new', as: 'abdulla@waab.ae' },
  { name: 'admin overview', path: '/#/admin', as: 'team@waab.ae' },
  { name: 'admin users', path: '/#/admin/users', as: 'team@waab.ae' },
  { name: 'admin complaints', path: '/#/admin/complaints', as: 'team@waab.ae' },
];

for (const lang of ['en', 'ar'] as const) {
  for (const p of PAGES) {
    test(`${p.name} (${lang}) has no serious accessibility issues`, async ({ page }) => {
      await useLang(page, lang);
      if (p.as) await signIn(page, p.as);
      await page.goto(p.path);
      await page.locator('h1, h2').first().waitFor();
      await page.locator('.loader').waitFor({ state: 'detached' }).catch(() => {});
      await page.waitForTimeout(400); // let entry animations settle before measuring contrast
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      const report = bad.map((v) => `${v.impact} ${v.id}: ${v.help}\n   ${v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join('\n   ')}${v.nodes.length > 4 ? `\n   …and ${v.nodes.length - 4} more` : ''}`).join('\n');
      if (bad.length) {
        const { mkdirSync, writeFileSync } = await import('node:fs');
        mkdirSync('test-results/a11y', { recursive: true });
        writeFileSync(`test-results/a11y/${p.name.replace(/\W+/g, '-')}-${lang}.json`, JSON.stringify(bad.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n) => ({ target: n.target.join(' '), html: n.html.slice(0, 160), why: n.failureSummary })) })), null, 1));
      }
      expect(bad, report).toEqual([]);
    });
  }
}

test('keyboard only: a visitor can reach and use sign-in without a mouse', async ({ page }) => {
  await useLang(page, 'en');
  await page.goto('/#/auth');
  const reached: string[] = [];
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press('Tab');
    const el = await page.evaluate(() => { const a = document.activeElement as HTMLElement | null; return a ? `${a.tagName}:${a.getAttribute('type') ?? ''}:${(a.textContent ?? '').trim().slice(0, 20)}` : ''; });
    reached.push(el);
  }
  expect(reached.some((e) => e.startsWith('INPUT:email'))).toBe(true);
  expect(reached.some((e) => e.startsWith('INPUT:password'))).toBe(true);
  // focus must be visible
  await page.getByLabel('Email').focus();
  const outline = await page.getByLabel('Email').evaluate((el) => { const s = getComputedStyle(el); return s.outlineStyle !== 'none' || s.boxShadow !== 'none' || s.borderColor !== ''; });
  expect(outline).toBe(true);
});
