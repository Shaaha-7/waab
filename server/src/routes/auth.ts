import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import type { Ctx } from '../context';
import { newId, now } from '../context';
import { checkPassword, clearSession, hashPassword, requireAuth, setSession } from '../auth';
import { AppError, conflict, h, unauthorized } from '../errors';
import { body, text } from '../validate';

const email = z.string().trim().toLowerCase().email().max(120);
const password = z.string().min(8).max(128);

export function authRoutes(ctx: Ctx) {
  const r = Router();
  // Strict limit on credential endpoints to slow down guessing.
  const limiter = rateLimit({
    windowMs: 15 * 60_000, limit: ctx.cfg.AUTH_RATE_LIMIT_MAX, standardHeaders: 'draft-8', legacyHeaders: false,
    skipSuccessfulRequests: true,
    handler: (_req, _res, next) => next(new AppError(429, 'rate_limited', 'Too many attempts. Try again later.')),
  });

  r.post('/register', limiter, body(z.object({
    name: text(80, 2), email, password,
    phone: z.string().trim().regex(/^\+?[0-9 ]{7,20}$/),
    role: z.enum(['grower', 'owner']), // admins are never self-registered
  })), h(async (req, res) => {
    if (!ctx.flags.has('signup')) throw new AppError(503, 'disabled', 'Sign-up is temporarily closed');
    const { name, email, phone, role, password } = req.body;
    if (await ctx.repo.userByEmail(email)) throw conflict('An account with this email already exists');
    const user = { id: newId('u-'), name, email, phone, role, verified: false, suspended: false, joined: now() };
    await ctx.repo.createUser(user, await hashPassword(password));
    ctx.log.info({ userId: user.id, role }, 'user registered');
    setSession(res, ctx.cfg, user);
    res.status(201).json({ user });
  }));

  r.post('/login', limiter, body(z.object({ email, password: z.string().min(1).max(128) })), h(async (req, res) => {
    const user = await checkPassword(ctx.repo, req.body.email, req.body.password);
    if (!user || user.suspended) {
      ctx.log.warn({ email: req.body.email.replace(/^(.).*@/, '$1***@') }, 'login failed');
      throw unauthorized('Invalid email or password');
    }
    setSession(res, ctx.cfg, user);
    res.json({ user });
  }));

  r.post('/logout', (_req, res) => { clearSession(res, ctx.cfg); res.json({ ok: true }); });
  r.get('/me', requireAuth, (req, res) => { res.json({ user: req.user }); });
  return r;
}
