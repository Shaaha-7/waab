import express, { type RequestHandler } from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import cookieParser from 'cookie-parser';
import pinoHttp from 'pino-http';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Config } from './config';
import { createRepo, openDb } from './db';
import { createLogger, type Logger } from './logger';
import { createJobs, postJson } from './jobs';
import { createAlerter, createMetrics } from './observability';
import { attachUser } from './auth';
import { AppError, errorHandler, h, notFoundRoute } from './errors';
import { reportToSentry, type ErrorReporter } from './sentry';
import { applyVerifiedPayment, stripeProvider, type PaymentProvider } from './payments';
import type { Ctx } from './context';
import { authRoutes } from './routes/auth';
import { appRoutes } from './routes/app';
import { adminRoutes } from './routes/admin';

export function createApp(cfg: Config, log: Logger = createLogger(cfg.LOG_LEVEL), opts: { payments?: PaymentProvider | null; reportError?: ErrorReporter } = {}) {
  const repo = createRepo(openDb({ url: cfg.DATABASE_URL, path: cfg.DB_PATH, onError: (err) => log.error({ err }, 'database connection error') }));
  const jobs = createJobs(log);
  const metrics = createMetrics();
  const flags = new Set(cfg.FLAGS.split(',').map((f) => f.trim()).filter(Boolean));
  const payments = opts.payments !== undefined ? opts.payments : stripeProvider(cfg);
  if (payments) flags.add('stripe');
  const ctx: Ctx = { cfg, repo, log, jobs, flags, payments, cache: { publicData: null } };

  jobs.register('alert', (p: { text: string }, signal) => postJson(cfg.ALERT_WEBHOOK_URL!, { text: p.text }, signal));
  // Email provider goes here (SES, SendGrid...). Until then, log the intent.
  jobs.register('email', async (p: { userId: string; title: string }) => { log.info({ email: p }, 'email queued (no provider configured)'); });

  const alert = createAlerter({ threshold: cfg.ALERT_5XX_THRESHOLD, windowMin: cfg.ALERT_WINDOW_MIN, webhook: cfg.ALERT_WEBHOOK_URL, jobs, log });
  const on5xx = () => { metrics.count5xx(); alert(); };

  const app = express();
  app.disable('x-powered-by');
  if (cfg.TRUST_PROXY) app.set('trust proxy', 1);

  // Correlation id: reuse the caller's x-request-id or mint one, echo it back.
  app.use((req, res, next) => {
    const incoming = req.get('x-request-id');
    const rid = incoming && /^[\w-]{8,64}$/.test(incoming) ? incoming : randomUUID();
    res.setHeader('x-request-id', rid);
    (req as { id?: string }).id = rid;
    next();
  });
  app.use(pinoHttp({
    logger: log,
    genReqId: (req) => (req as { id?: string }).id ?? randomUUID(),
    customLogLevel: (_req, res, err) => (err || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info'),
    serializers: { req: (r) => ({ id: r.id, method: r.method, url: r.url }), res: (r) => ({ status: r.statusCode }) },
    autoLogging: { ignore: (req) => req.url === '/api/health' },
  }));
  app.use(metrics.middleware);

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'blob:'],
        connectSrc: ["'self'", ...(cfg.SENTRY_DSN ? [new URL(cfg.SENTRY_DSN).origin] : [])],
        frameAncestors: ["'none'"],
        objectSrc: ["'none'"],
        // Only over HTTPS: on plain-http localhost, Safari would rewrite the app's own assets to https and load nothing.
        upgradeInsecureRequests: cfg.NODE_ENV === 'production' ? [] : null,
      },
    },
    crossOriginEmbedderPolicy: false,
    xFrameOptions: { action: 'deny' }, // never shown inside another site's frame
  }));
  // The app needs no camera, microphone, location or payment APIs in the page (Stripe runs on its own site).
  app.use((_req, res, next) => { res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()'); next(); });

  /* ---------- system endpoints (before rate limiting) ---------- */
  app.get('/api/health', h(async (_req, res) => {
    const ok = await Promise.race([repo.ping(), new Promise<false>((r) => setTimeout(r, 5_000, false))]).catch(() => false);
    res.status(ok ? 200 : 503).json({ status: ok ? 'ok' : 'degraded', db: ok, uptime: Math.round(process.uptime()) });
  }));
  app.get('/api/metrics', (req, res, next) => {
    const token = cfg.METRICS_TOKEN;
    const given = (req.get('authorization') ?? '').replace(/^Bearer /, '');
    const ok = token && given.length === token.length && timingSafeEqual(Buffer.from(given), Buffer.from(token));
    if (!ok) return next(new AppError(401, 'auth', 'Metrics token required'));
    const j = jobs.stats();
    res.type('text/plain; version=0.0.4').send(metrics.render({ waab_jobs_pending: j.pending, waab_jobs_failed_total: j.failed, waab_jobs_retried_total: j.retried }));
  });

  /*
   * Stripe webhook: needs the raw body for its signature, so it sits before the
   * JSON parser, the browser-origin check and the rate limit (Stripe retries).
   */
  app.post('/api/webhooks/stripe', express.raw({ type: 'application/json', limit: '1mb' }), h(async (req, res) => {
    if (!ctx.payments) throw new AppError(404, 'not_found', 'Not found');
    let event;
    try { event = ctx.payments.webhookEvent(req.body as Buffer, req.get('stripe-signature') ?? ''); }
    catch (err) { if (err instanceof AppError) throw err; req.log.warn({ err: (err as Error).message }, 'stripe webhook rejected'); throw new AppError(400, 'validation', 'Invalid signature'); }
    if ((event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') && event.sessionId) {
      const v = await ctx.payments.verify(event.sessionId);
      try { if (v.paid) await applyVerifiedPayment(ctx, v); }
      catch (err) {
        // Permanent problems (wrong amount, cancelled booking) are logged for a manual refund; retrying won't help.
        if (err instanceof AppError && err.status === 409) { req.log.error({ err: err.message, session: event.sessionId }, 'paid session could not be applied'); }
        else throw err;
      }
    }
    res.json({ received: true });
  }));

  app.use('/api', rateLimit({
    windowMs: 15 * 60_000, limit: cfg.RATE_LIMIT_MAX, standardHeaders: 'draft-8', legacyHeaders: false,
    handler: (_req, _res, next) => next(new AppError(429, 'rate_limited', 'Too many requests. Please slow down.')),
  }));
  app.use(express.json({ limit: '4mb' }));
  app.use(cookieParser());

  // CSRF defence in depth (cookies are SameSite=Lax): browser writes must come from our origin.
  const sameOrigin: RequestHandler = (req, _res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const origin = req.get('origin');
    // Allowed: the configured web origin (dev server on another port) or this server's own origin.
    const self = `${req.protocol}://${req.get('host')}`;
    if (origin && origin !== cfg.APP_ORIGIN && origin !== self) return next(new AppError(403, 'forbidden', 'Cross-site request blocked'));
    if (req.get('content-length') !== '0' && req.body && !req.is('application/json') && req.get('content-length')) return next(new AppError(415, 'validation', 'Use application/json'));
    next();
  };
  app.use('/api', sameOrigin, attachUser(cfg, repo));
  app.get('/api/flags', (_req, res) => { res.json({ flags: [...flags] }); });
  app.use('/api/auth', authRoutes(ctx));
  app.use('/api/admin', adminRoutes(ctx));
  app.use('/api', appRoutes(ctx));
  app.use('/api', notFoundRoute);

  /* ---------- built frontend (production) ---------- */
  const dist = resolve('dist');
  if (cfg.SERVE_STATIC && existsSync(dist)) {
    app.use('/assets', express.static(resolve(dist, 'assets'), { immutable: true, maxAge: '1y' }));
    app.use(express.static(dist, { index: false, maxAge: 0 }));
    app.get('*', (_req, res) => { res.set('Cache-Control', 'no-cache'); res.sendFile(resolve(dist, 'index.html')); });
  }

  app.use(errorHandler(log, on5xx, opts.reportError ?? reportToSentry));
  return { app, ctx, close: async () => { jobs.stop(); await repo.close(); } };
}
