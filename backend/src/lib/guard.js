/** Counters in the database, so limits hold over restarts and for several servers. */
import { ipKeyGenerator } from 'express-rate-limit';
import { Throttle } from '../models/index.js';
import { config } from '../config.js';
import { keyed } from './util.js';

const id = (key) => keyed(`throttle:${key}`);

/** Count one try. False when there were more than `max` in the last `minutes`. */
export async function hit(key, max, minutes) {
  const now = new Date();
  const open = { $gt: ['$until', now] };
  const count = () =>
    Throttle.collection.findOneAndUpdate(
      { _id: id(key) },
      [{ $set: { n: { $cond: [open, { $add: ['$n', 1] }, 1] }, until: { $cond: [open, '$until', new Date(+now + minutes * 6e4)] } } }],
      { upsert: true, returnDocument: 'after' },
    );
  const row = await count().catch((e) => {
    if (e.code !== 11000) throw e;
    return count();
  });
  return row.n <= max;
}
export const clear = (key) => Throttle.deleteOne({ _id: id(key) });
const takeBack = (key) => Throttle.updateOne({ _id: id(key), n: { $gt: 0 } }, { $inc: { n: -1 } });

/** One visitor. An IPv6 customer owns a whole block of addresses. */
export const visitorOf = (req) => (req.ip ? ipKeyGenerator(req.ip, 56) : 'unknown');

/**
 * Limits wrong passwords. A browser that has signed in to this account before has
 * its own counter, so strangers cannot lock the owner out of it.
 */
export async function signInGuard(req, kind, email, device) {
  const own = device ? `${kind}:device:${device}` : `${kind}:${email}:${visitorOf(req)}`;
  const all = device ? null : `${kind}:${email}`;
  const free = await hit(own, config.limits.signIn, 15);
  const ok = free && (!all || (await hit(all, config.limits.signIn * 4, 15)));
  return { ok, passed: () => Promise.all([clear(own), all && takeBack(all)]) };
}
