/**
 * Who may open an order. Its owner always can. Others hold a cookie for this one
 * order: from the order number and contact (state only), from the link in an email
 * (everything, and paying), or from an emailed code (also cancel and return).
 */
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { Order } from '../models/index.js';
import { HttpError, missing } from '../lib/errors.js';
import { addDays, keyed, safeEqual, text } from '../lib/util.js';
import { hit } from '../lib/guard.js';
import { mailReady, sendMail } from './mail.js';

export const STATE = 1;
export const OPEN = 2;
export const CHANGE = 3;
const LINK_DAYS = 60;
const cookieOf = (o) => `dj_o_${o.number}`;

function held(req, o) {
  try {
    const t = jwt.verify(req.cookies[cookieOf(o)], config.jwtSecret, { audience: 'order', algorithms: ['HS256'] });
    if (t.n !== o.number) return null;
    return { level: t.a > Date.now() ? CHANGE : t.l, l: t.l, a: t.a };
  } catch {
    return null;
  }
}
/** Give this browser access to an order. The right to change it lasts a day. */
export function grant(req, res, o, level) {
  const old = held(req, o);
  const l = Math.max(old?.l || 0, Math.min(level, OPEN));
  const a = level === CHANGE ? Date.now() + 864e5 : old?.a || 0;
  res.cookie(cookieOf(o), jwt.sign({ n: o.number, l, a }, config.jwtSecret, { audience: 'order', expiresIn: '30d' }), {
    httpOnly: true, secure: config.production, sameSite: 'lax', path: '/api/orders', maxAge: 30 * 864e5,
  });
  return level;
}
export const find = (number) => Order.findOne({ number: text(number).toUpperCase() }).select('+accessKey');

export async function own(req, need = STATE) {
  const o = await find(req.params.number);
  const level = !o ? 0 : req.customer && o.customerId?.equals(req.customer._id) ? CHANGE : held(req, o)?.level || 0;
  if (!level) throw missing('This order');
  if (level < need) throw new HttpError(403, 'Please confirm with the code we send to your email.', { code: 'Needed' });
  return { o, level };
}

/** The key of the emailed link, good until 60 days after the last step of the order. */
export function linkOk(o, key) {
  const last = o.history.at(-1)?.at || o.createdAt;
  return !!key && safeEqual(key, o.accessKey) && addDays(last, LINK_DAYS) > new Date();
}

export async function sendCode(o) {
  if (config.production && !mailReady()) throw new HttpError(503, 'We cannot send a code right now. Please call us.');
  if (!(await hit(`code:${o.number}`, 4, 60))) throw new HttpError(429, 'We have sent several codes. Look in your email, or try again in an hour.');
  const code = String(crypto.randomInt(1e6)).padStart(6, '0');
  await Order.updateOne({ _id: o._id }, { $set: { code: { hash: keyed(`${o.number}:${code}`), until: new Date(Date.now() + 15 * 6e4), tries: 0 } } });
  if (!mailReady() && process.env.NODE_ENV === 'development') console.log(`Code for ${o.number}: ${code}`);
  await sendMail({ to: o.customer.email, subject: `Your code for order ${o.number}`, body: `${code} is your code to open order ${o.number} at Danny & Jones. It works for 15 minutes.\n\nIf you did not ask for it, you can ignore this message. Never tell the code to anybody.` });
}
export async function useCode(o, code) {
  // Count the try first, so many at once do not get more tries
  const row = await Order.findOneAndUpdate({ _id: o._id, 'code.until': { $gt: new Date() }, 'code.tries': { $lt: 5 } }, { $inc: { 'code.tries': 1 } }, { returnDocument: 'after' }).select('+code');
  if (!row || !safeEqual(keyed(`${o.number}:${code}`), row.code.hash)) throw new HttpError(400, 'This code is not right or too old. Ask for a new one.', { code: 'Not right' });
  await Order.updateOne({ _id: o._id }, { $unset: { code: 1 } });
}
