import crypto from 'node:crypto';
import { config } from '../config.js';

export const money = (n) => '₹' + Math.round(n || 0).toLocaleString('en-IN');
export const addDays = (date, days) => new Date(new Date(date).getTime() + days * 864e5);
export const token = (bytes = 16) => crypto.randomBytes(bytes).toString('hex');
export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
/** Like sha256, but useless to somebody who only has the database. */
export const keyed = (s) => crypto.createHmac('sha256', config.jwtSecret).update(String(s)).digest('hex');
/** First name for a greeting: letters only, so it can never carry a link. */
export const greeting = (name) => String(name || '').trim().split(/\s+/)[0].replace(/[^\p{L}\p{M}'’-]/gu, '').slice(0, 40) || 'customer';
export const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const slugify = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 70);
export const safeEqual = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};
/** Cell for a CSV file. A leading = + - @ would run as a formula in Excel. */
export const csvCell = (v) => {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s) && typeof v !== 'number') s = "'" + s;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const page = (query, size = 25) => {
  const limit = Math.min(200, Math.max(1, Number(query.limit) || size));
  const number = Math.max(1, Number(query.page) || 1);
  return { limit, number, skip: (number - 1) * limit };
};
/** Query values must be plain text, never an object such as { $ne: '' }. */
export const text = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
