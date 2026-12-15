import { loadConfig, loadDotEnv } from './config';
import { createLogger } from './logger';
import { createApp } from './app';
import { flushSentry, initSentry } from './sentry';
import { seedDemo } from './seedDb';
import { scheduleReminders } from './reminders';

loadDotEnv();
const cfg = loadConfig();
const log = createLogger(cfg.LOG_LEVEL);
initSentry(cfg);
const { app, ctx, close } = createApp(cfg, log);

// Fail fast if the database is unreachable or a migration fails.
await ctx.repo.ready();
log.info({ db: ctx.repo.kind }, 'database ready');

if (cfg.SEED_DEMO) await seedDemo(ctx.repo, cfg.DEMO_PASSWORD, log);
const stopReminders = scheduleReminders(ctx);

const server = app.listen(cfg.PORT, () => log.info({ port: cfg.PORT, env: cfg.NODE_ENV, flags: [...ctx.flags] }, 'waab api listening'));
server.requestTimeout = 30_000;
server.headersTimeout = 35_000;

// Graceful shutdown: stop taking requests, let in-flight ones finish, then close the DB.
let closing = false;
function shutdown(signal: string) {
  if (closing) return;
  closing = true;
  log.info({ signal }, 'shutting down');
  stopReminders();
  server.close(() => { void close().catch((err) => log.error({ err }, 'closing the database failed')).then(() => { log.info('bye'); return flushSentry(); }).finally(() => process.exit(0)); });
  setTimeout(() => { log.error('forced exit after timeout'); process.exit(1); }, 10_000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (err) => log.error({ err }, 'unhandled rejection'));
process.on('uncaughtException', (err) => { log.fatal({ err }, 'uncaught exception'); shutdown('uncaughtException'); });
