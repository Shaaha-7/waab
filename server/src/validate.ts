import { z, type ZodTypeAny } from 'zod';
import type { RequestHandler } from 'express';
import { badRequest } from './errors';

/* Every incoming payload is parsed by a schema: unknown keys are dropped,
   strings are trimmed, control characters removed and lengths capped. */

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
export const text = (max: number, min = 0) => z.string().transform((s) => s.replace(CONTROL, '').trim()).pipe(z.string().min(min).max(max));
export const id = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/);
export const bilingual = (max: number, min = 1) => z.object({ ar: text(max, min), en: text(max, min) });
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => !Number.isNaN(Date.parse(s)), 'invalid date');

/** data:image/...;base64 with a byte cap (base64 length * 3/4). */
export const imageDataUrl = (maxBytes: number, types = ['jpeg', 'png', 'webp']) =>
  z.string().max(Math.ceil(maxBytes * 4 / 3) + 40)
    .regex(new RegExp(`^data:image/(${types.join('|')});base64,[A-Za-z0-9+/]+=*$`), 'must be a base64 image');

export function body<S extends ZodTypeAny>(schema: S): RequestHandler {
  return (req, _res, next) => {
    const r = schema.safeParse(req.body ?? {});
    if (!r.success) return next(badRequest('Some fields are invalid', [...new Set(r.error.issues.map((i) => i.path.join('.') || '(body)'))]));
    req.body = r.data;
    next();
  };
}

export function params(names: string[]): RequestHandler {
  return (req, _res, next) => {
    for (const n of names) if (!id.safeParse(req.params[n]).success) return next(badRequest('Invalid id', [n]));
    next();
  };
}
