import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { Logger } from './logger';

export type ErrorCode = 'validation' | 'auth' | 'forbidden' | 'not_found' | 'conflict' | 'rate_limited' | 'disabled' | 'payload_too_large' | 'generic';

/** An error that is safe to show to the client. Anything else becomes a generic 500. */
export class AppError extends Error {
  constructor(public status: number, public code: ErrorCode, message: string, public fields?: string[]) {
    super(message);
  }
}

export const badRequest = (msg = 'Invalid request', fields?: string[]) => new AppError(400, 'validation', msg, fields);
export const unauthorized = (msg = 'Please sign in') => new AppError(401, 'auth', msg);
export const forbidden = () => new AppError(403, 'forbidden', 'You do not have access to this');
export const notFound = (what = 'Resource') => new AppError(404, 'not_found', `${what} not found`);
export const conflict = (msg: string) => new AppError(409, 'conflict', msg);

export const notFoundRoute: RequestHandler = (_req, _res, next) => next(notFound('Route'));

export function errorHandler(log: Logger, on5xx: () => void, report: (err: unknown, req: Parameters<ErrorRequestHandler>[1], requestId: string) => void = () => {}): ErrorRequestHandler {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  return (err, req, res, _next) => {
    const requestId = String(res.getHeader('x-request-id') ?? '');
    if (err?.type === 'entity.too.large') err = new AppError(413, 'payload_too_large', 'Request is too large');
    if (err?.type === 'entity.parse.failed') err = badRequest('Malformed JSON');
    if (err instanceof AppError) {
      if (err.status >= 500) { on5xx(); report(err, req, requestId); }
      req.log?.warn({ code: err.code, status: err.status }, err.message);
      res.status(err.status).json({ error: { code: err.code, message: err.message, fields: err.fields }, requestId });
      return;
    }
    // Unknown error: log everything internally, reveal nothing.
    on5xx();
    (req.log ?? log).error({ err }, 'unhandled error');
    report(err, req, requestId);
    res.status(500).json({ error: { code: 'generic', message: 'Something went wrong. Please try again.' }, requestId });
  };
}

/** Wrap async handlers so rejections reach the error handler. */
export const h = (fn: RequestHandler): RequestHandler => (req, res, next) => {
  try { Promise.resolve(fn(req, res, next)).catch(next); } catch (e) { next(e); }
};
