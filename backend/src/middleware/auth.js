import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { Customer, Revoked, Staff } from '../models/index.js';
import { ROLES } from '../lib/constants.js';
import { denied, HttpError } from '../lib/errors.js';
import { token } from '../lib/util.js';

const cookie = (days) => ({ httpOnly: true, secure: config.production, sameSite: 'lax', path: '/api', maxAge: days * 864e5 });
const CUSTOMER = 'dj_customer';
const STAFF = 'dj_staff';

/** Marks a browser that has signed in to this account before; see lib/guard.js. */
const DEVICE = { customer: 'dj_device_c', staff: 'dj_device_s' };
const remember = (res, kind, account) =>
  res.cookie(DEVICE[kind], jwt.sign({ sub: account.id, k: kind, jti: token(12) }, config.jwtSecret, { audience: 'device', expiresIn: '180d' }), cookie(180));
export function deviceOf(req, kind, account) {
  const t = req.cookies[DEVICE[kind]] && read(req.cookies[DEVICE[kind]], 'device');
  return t && account && t.k === kind && t.sub === account.id ? t.jti : null;
}

const sign = (account, audience, expiresIn) => jwt.sign({ sub: account.id, s: account.session, jti: token(12) }, config.jwtSecret, { audience, expiresIn });
export const signInCustomer = (res, c) => {
  remember(res, 'customer', c);
  res.cookie(CUSTOMER, sign(c, 'customer', '30d'), cookie(30));
};
export const signInStaff = (res, s) => {
  remember(res, 'staff', s);
  res.cookie(STAFF, sign(s, 'staff', '12h'), {
    ...cookie(0.5),
    path: '/api/admin',
    sameSite: 'strict',
  });
};
/** A copy of the cookie must not work after signing out. */
async function revoke(cookie, audience) {
  const t = cookie && read(cookie, audience);
  if (t?.jti) await Revoked.updateOne({ _id: t.jti }, { $set: { until: new Date(t.exp * 1000) } }, { upsert: true });
}
export async function signOutCustomer(req, res) {
  await revoke(req.cookies[CUSTOMER], 'customer');
  res.clearCookie(CUSTOMER, { path: '/api' });
}
export async function signOutStaff(req, res) {
  await revoke(req.cookies[STAFF], 'staff');
  res.clearCookie(STAFF, { path: '/api/admin' });
}
/** The account of a cookie, unless it was signed out. */
async function whose(M, cookie, audience) {
  const t = cookie && read(cookie, audience);
  if (!t) return null;
  const [account, out] = await Promise.all([M.findById(t.sub), Revoked.exists({ _id: t.jti })]);
  return account && !out && account.session === t.s ? account : null;
}

const read = (token, audience) => {
  try {
    return jwt.verify(token, config.jwtSecret, { audience, algorithms: ['HS256'] });
  } catch {
    return null;
  }
};

/** Adds req.customer when somebody is signed in. */
export async function customer(req, res, next) {
  const c = await whose(Customer, req.cookies[CUSTOMER], 'customer');
  if (c && !c.blocked) req.customer = c;
  next();
}
export function needCustomer(req, res, next) {
  next(req.customer ? undefined : new HttpError(401, 'Please sign in.'));
}

export async function staff(req, res, next) {
  const s = await whose(Staff, req.cookies[STAFF], 'staff');
  if (!s || !s.active) throw new HttpError(401, 'Please sign in.');
  req.staff = s;
  const rights = new Set(ROLES[s.role]?.can || []);
  req.can = (right) => rights.has(right);
  if (s.mustChange && !['/me', '/logout', '/password'].includes(req.path)) throw new HttpError(403, 'Choose your own password first.');
  if (config.twoStep && !s.twoStep && !['/me', '/logout', '/password', '/two-step/start', '/two-step/confirm'].includes(req.path)) throw new HttpError(403, 'Set up your authenticator app first.');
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
