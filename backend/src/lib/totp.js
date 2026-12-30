/** Codes of an authenticator app (RFC 6238: SHA-1, 6 digits, 30 seconds). */
import crypto from 'node:crypto';
import { config } from '../config.js';
import { safeEqual } from './util.js';

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const newSecret = () => [...crypto.randomBytes(32)].map((b) => ABC[b & 31]).join('');
const bytes = (secret) => {
  let bits = '';
  for (const c of secret) bits += ABC.indexOf(c).toString(2).padStart(5, '0');
  return Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
};
export const stepAt = (time = Date.now()) => Math.floor(time / 30000);
export function codeAt(secret, step) {
  const at = Buffer.alloc(8);
  at.writeBigUInt64BE(BigInt(step));
  const h = crypto.createHmac('sha1', bytes(secret)).update(at).digest();
  return String((h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1e6).padStart(6, '0');
}
/** The time step a code belongs to, or null. One step of clock difference is fine. */
export function stepOf(secret, code, now = stepAt()) {
  for (const step of [now, now - 1, now + 1]) if (safeEqual(codeAt(secret, step), code)) return step;
  return null;
}
export const addressFor = (secret, email) => `otpauth://totp/${encodeURIComponent(`Danny & Jones:${email}`)}?secret=${secret}&issuer=${encodeURIComponent('Danny & Jones')}`;

/* The secret is stored encrypted: a copy of the database alone does not give codes */
const key = () => Buffer.from(crypto.hkdfSync('sha256', config.jwtSecret, '', 'staff two step', 32));
export function seal(text) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  return Buffer.concat([iv, c.update(text, 'utf8'), c.final(), c.getAuthTag()]).toString('base64');
}
export function unseal(sealed) {
  const b = Buffer.from(sealed, 'base64');
  const d = crypto.createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12), { authTagLength: 16 });
  d.setAuthTag(b.subarray(-16));
  return Buffer.concat([d.update(b.subarray(12, -16)), d.final()]).toString('utf8');
}
