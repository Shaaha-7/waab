import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { RequestHandler, Response } from 'express';
import type { Role, User } from '../../src/types';
import type { Config } from './config';
import type { Repo } from './db';
import { forbidden, unauthorized } from './errors';

export const COOKIE = 'waab_session';
const BCRYPT_COST = 12;
// Compared against when the email is unknown, so timing does not reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 4);

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express { interface Request { user?: User } }
}

export const hashPassword = (pw: string, cost = BCRYPT_COST) => bcrypt.hash(pw, cost);

export async function checkPassword(repo: Repo, email: string, pw: string) {
  const row = await repo.userByEmail(email);
  const ok = await bcrypt.compare(pw, row?.hash ?? DUMMY_HASH);
  return ok && row ? row.user : null;
}

export function setSession(res: Response, cfg: Config, user: User) {
  const token = jwt.sign({ sub: user.id, role: user.role }, cfg.JWT_SECRET, { algorithm: 'HS256', expiresIn: `${cfg.SESSION_DAYS}d` });
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: cfg.NODE_ENV === 'production', maxAge: cfg.SESSION_DAYS * 864e5, path: '/' });
}
export const clearSession = (res: Response, cfg: Config) => res.clearCookie(COOKIE, { httpOnly: true, sameSite: 'lax', secure: cfg.NODE_ENV === 'production', path: '/' });

/** Reads the session cookie and loads the user fresh from the DB on every request. */
export function attachUser(cfg: Config, repo: Repo): RequestHandler {
  return (req, _res, next) => {
    const token = req.cookies?.[COOKIE];
    if (!token) return next();
    let sub: string;
    try { sub = (jwt.verify(token, cfg.JWT_SECRET, { algorithms: ['HS256'] }) as { sub: string }).sub; }
    catch { return next(); } // expired or tampered token: treat as signed out
    repo.get('users', sub).then((u) => {
      if (u && !u.suspended) req.user = u; // suspended users lose access immediately
      next();
    }, next); // a database error is a server error, not "signed out"
  };
}

export const requireAuth: RequestHandler = (req, _res, next) => (req.user ? next() : next(unauthorized()));

export const requireRole = (...roles: Role[]): RequestHandler => (req, _res, next) => {
  if (!req.user) return next(unauthorized());
  if (!roles.includes(req.user.role)) return next(forbidden());
  next();
};
