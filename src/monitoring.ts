/* Browser error tracking (Sentry). Loaded only when the server reports a DSN,
   so visitors download nothing extra when monitoring is off. No personal data is sent. */
type SentryModule = typeof import('@sentry/react');
let sentry: SentryModule | null = null;
let started = false;
const early: unknown[] = [];

export async function startMonitoring(m: { dsn: string; environment: string } | null | undefined, userId?: string) {
  if (!m || started) return;
  started = true;
  const S = await import('@sentry/react');
  S.init({
    dsn: m.dsn,
    environment: m.environment,
    tracesSampleRate: 0,
    dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false, stackFrameVariables: false },
  });
  sentry = S;
  setUser(userId);
  early.splice(0).forEach((e) => S.captureException(e));
}

export function setUser(id?: string) { sentry?.setUser(id ? { id } : null); }

export function reportError(e: unknown) {
  if (sentry) sentry.captureException(e);
  else if (!started && early.length < 10) early.push(e); // kept until monitoring starts (if it does)
}
