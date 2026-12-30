import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { Customer, Staff } from '../models/index.js';
import { ROLES } from '../lib/constants.js';
import { denied, HttpError } from '../lib/errors.js';

const cookie = (days) => ({ httpOnly: true, secure: config.production, sameSite: 'lax', path: '/api', maxAge: days * 864e5 });
const CUSTOMER = 'dj_customer';
const STAFF = 'dj_staff';

export const signInCustomer = (res, c) =>
  res.cookie(CUSTOMER, jwt.sign({ sub: c.id, s: c.session }, config.jwtSecret, { audience: 'customer', expiresIn: '30d' }), cookie(30));
export const signInStaff = (res, s) =>
  res.cookie(STAFF, jwt.sign({ sub: s.id, s: s.session }, config.jwtSecret, { audience: 'staff', expiresIn: '12h' }), {
    ...cookie(0.5),
    path: '/api/admin',
    sameSite: 'strict',
  });
export const signOutCustomer = (res) => res.clearCookie(CUSTOMER, { path: '/api' });
export const signOutStaff = (res) => res.clearCookie(STAFF, { path: '/api/admin' });

const read = (token, audience) => {
  try {
    return jwt.verify(token, config.jwtSecret, { audience, algorithms: ['HS256'] });
  } catch {
    return null;
  }
};

/** Adds req.customer when somebody is signed in. */
export async function customer(req, res, next) {
  const t = req.cookies[CUSTOMER] && read(req.cookies[CUSTOMER], 'customer');
  if (t) {
    const c = await Customer.findById(t.sub);
    if (c && c.session === t.s && !c.blocked) req.customer = c;
  }
  next();
}
export function needCustomer(req, res, next) {
  next(req.customer ? undefined : new HttpError(401, 'Please sign in.'));
}

export async function staff(req, res, next) {
  const t = req.cookies[STAFF] && read(req.cookies[STAFF], 'staff');
  const s = t && (await Staff.findById(t.sub));
  if (!s || !s.active || s.session !== t.s) throw new HttpError(401, 'Please sign in.');
  req.staff = s;
  const rights = new Set(ROLES[s.role]?.can || []);
  req.can = (right) => rights.has(right);
  if (s.mustChange && !['/me', '/logout', '/password'].includes(req.path)) throw new HttpError(403, 'Choose your own password first.');
  next();
}
/** need('money') or need('stage', 'make') for any of several rights */
export const need =
  (...rights) =>
  (req, res, next) =>
    next(rights.some((r) => req.can(r)) ? undefined : denied());

/** Browsers send Origin with every change; a foreign one is refused. */
export function sameOrigin(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  if (!origin) return next(req.get('sec-fetch-site') === 'cross-site' ? denied('Refused.') : undefined);
  const ok = origin === new URL(config.siteUrl).origin || (!config.production && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin));
  next(ok ? undefined : denied('Refused: this request came from another site.'));
}
