import { defineConfig, devices } from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/* End-to-end tests in real browsers against the built app (npm run build first).
   The server starts with fresh demo data each run; Stripe is off so the demo checkout is used. */
const PORT = 8790;
const db = join(mkdtempSync(join(tmpdir(), 'waab-e2e-')), 'pglite'); // embedded Postgres, fresh each run

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
    { name: 'mobile-chrome', use: { ...devices['Pixel 7'] } },
    { name: 'mobile-safari', use: { ...devices['iPhone 14'] } },
  ],
  webServer: {
    command: 'npx tsx server/src/index.ts',
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      NODE_ENV: 'development', // plain-http cookies, so Safari's engine keeps the session on localhost
      SERVE_STATIC: 'true',
      SEED_DEMO: 'true',
      DB_PATH: db,
      API_PORT: String(PORT),
      APP_ORIGIN: `http://localhost:${PORT}`,
      RATE_LIMIT_MAX: '100000',
      AUTH_RATE_LIMIT_MAX: '1000',
      LOG_LEVEL: 'warn',
      DATABASE_URL: '', // blank = embedded database (overrides a local .env)
      STRIPE_SECRET_KEY: '', // blank = not set (overrides a local .env)
      STRIPE_WEBHOOK_SECRET: '',
      SENTRY_DSN: '',
    },
  },
});
