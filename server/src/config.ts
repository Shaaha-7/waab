import { z } from 'zod';

/*
 * All configuration comes from environment variables (12-factor).
 * Secrets never live in source code: copy .env.example to .env locally,
 * and use the host's secret manager in production.
 */

const bool = z.enum(['true', 'false', '1', '0']).transform((v) => v === 'true' || v === '1');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(8787),
  // PostgreSQL connection string (Neon: the pooled one, with sslmode=require). Required in production.
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\/\S+$/, 'Must be a postgres:// connection string').optional(),
  // Without DATABASE_URL (development and tests): embedded Postgres (PGlite) in this folder, or ':memory:'.
  DB_PATH: z.string().default('data/pglite'),
  JWT_SECRET: z.string().min(32).default('dev-only-secret-change-me-dev-only-secret'),
  SESSION_DAYS: z.coerce.number().int().min(1).max(90).default(7),
  APP_ORIGIN: z.string().url().default('http://localhost:5180'),
  TRUST_PROXY: bool.default(false),
  SEED_DEMO: bool.optional(),
  // A public demo site: production hardening, but with demo data and demo accounts. Never for real users.
  DEMO_SITE: bool.default(false),
  DEMO_PASSWORD: z.string().min(8).default('waab-demo-2026'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  METRICS_TOKEN: z.string().min(16).optional(),
  ALERT_WEBHOOK_URL: z.string().url().optional(),
  // Sentry error tracking (optional). The same DSN is used by the server and the browser.
  SENTRY_DSN: z.string().url().regex(/^https:\/\/[\w]+@[\w.-]+\/\d+$/, 'Expected a Sentry DSN').optional(),
  ALERT_5XX_THRESHOLD: z.coerce.number().int().min(1).default(10),
  ALERT_WINDOW_MIN: z.coerce.number().int().min(1).default(5),
  FLAGS: z.string().default('payments,signup,guidance'),
  RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(300),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(10),
  SERVE_STATIC: bool.optional(),
  // Stripe: when the secret key is set, payments go through Stripe Checkout instead of the demo checkout.
  STRIPE_SECRET_KEY: z.string().regex(/^(sk|rk)_(test|live)_\w+$/, 'Must be a Stripe secret key').optional(),
  STRIPE_WEBHOOK_SECRET: z.string().regex(/^whsec_\w+$/, 'Must be a Stripe webhook signing secret').optional(),
});

export type Config = z.infer<typeof schema> & { SEED_DEMO: boolean; SERVE_STATIC: boolean };

const DEV_SECRET = 'dev-only-secret-change-me-dev-only-secret';

export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  // A blank line like `METRICS_TOKEN=` in .env means "not set".
  const cleaned = Object.fromEntries(Object.entries(env).filter(([, v]) => v !== undefined && v.trim() !== ''));
  // API_PORT wins over PORT, so a dev tool that sets PORT for the web server can't hijack the API port.
  if (cleaned.API_PORT) cleaned.PORT = cleaned.API_PORT;
  const parsed = schema.safeParse(cleaned);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => i.path.join('.')).join(', ');
    throw new Error(`Invalid configuration: ${fields}`);
  }
  const c = parsed.data;
  const prod = c.NODE_ENV === 'production';
  if (prod && c.JWT_SECRET === DEV_SECRET) throw new Error('JWT_SECRET must be set in production');
  if (prod && !c.DATABASE_URL) throw new Error('DATABASE_URL must be set in production (the embedded database is for development and tests only)');
  if (prod && c.SEED_DEMO && !c.DEMO_SITE) throw new Error('SEED_DEMO must not be enabled in production (set DEMO_SITE=true only for a throwaway demo site)');
  const live = /^(sk|rk)_live_/.test(c.STRIPE_SECRET_KEY ?? '');
  if (live && (!prod || c.DEMO_SITE || c.SEED_DEMO)) throw new Error('Live Stripe keys are only allowed in production without demo data (use sk_test_ keys)');
  return { ...c, SEED_DEMO: c.SEED_DEMO ?? !prod, SERVE_STATIC: c.SERVE_STATIC ?? prod };
}

/** Load .env if present (Node 24 built-in), without overriding real env vars. */
export function loadDotEnv() {
  try { process.loadEnvFile(); } catch { /* no .env file: fine */ }
}
