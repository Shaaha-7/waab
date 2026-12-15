import * as Sentry from '@sentry/node';
import type { Request } from 'express';
import type { Config } from './config';

/* Error tracking. Does nothing unless SENTRY_DSN is set.
   Sends only what helps fix a bug: the error, the route, the request id and the user's id/role.
   Never cookies, auth headers, request bodies or email addresses. */

let enabled = false;

export function sentryEnvironment(cfg: Config) { return cfg.DEMO_SITE ? 'demo' : cfg.NODE_ENV; }

export function initSentry(cfg: Config) {
  if (!cfg.SENTRY_DSN || enabled) return;
  Sentry.init({
    dsn: cfg.SENTRY_DSN,
    environment: sentryEnvironment(cfg),
    release: process.env.RENDER_GIT_COMMIT || process.env.GIT_COMMIT || undefined,
    // Collect no personal data: no user info, cookies, headers, bodies, query strings or local variables.
    dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false, stackFrameVariables: false },
    tracesSampleRate: 0,
    beforeSend(event) {
      if (event.request) {
        delete event.request.cookies;
        delete event.request.data;
        if (event.request.headers) for (const k of Object.keys(event.request.headers)) if (/cookie|authorization|stripe-signature/i.test(k)) delete event.request.headers[k];
      }
      if (event.user) event.user = { id: event.user.id };
      return event;
    },
  });
  enabled = true;
}

export type ErrorReporter = (err: unknown, req: Request, requestId: string) => void;

export const reportToSentry: ErrorReporter = (err, req, requestId) => {
  if (!enabled) return;
  Sentry.withScope((scope) => {
    scope.setTag('request_id', requestId);
    scope.setTag('route', req.route?.path ? `${req.baseUrl}${req.route.path}` : req.path);
    scope.setTag('method', req.method);
    if (req.user) { scope.setUser({ id: req.user.id }); scope.setTag('role', req.user.role); }
    Sentry.captureException(err);
  });
};

/** Wait for queued events before the process exits. */
export const flushSentry = () => (enabled ? Sentry.flush(2000) : Promise.resolve(true));
