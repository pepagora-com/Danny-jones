import { config } from '../config.js';
import { Audit, Staff } from '../models/index.js';
import { hit } from '../lib/guard.js';
import { sendMail } from './mail.js';

/** Ask the website to rebuild pages that show changed data. */
export async function refreshSite(tags) {
  try {
    const res = await fetch(`${config.frontendUrl}/internal/revalidate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${config.revalidateSecret}` },
      body: JSON.stringify({ tags: [].concat(tags) }),
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) console.error('revalidate', res.status);
  } catch (e) {
    console.error('revalidate', e.message);
  }
}

/** History of the admin. Each entry is also one line of output, so a log service can keep a copy elsewhere. */
export function record(req, action, target, detail) {
  if (process.env.NODE_ENV !== 'test') console.log(JSON.stringify({ log: 'security', at: new Date(), by: String(req.staff?._id || ''), action, target: String(target ?? ''), ip: req.ip }));
  return Audit.create({ by: req.staff?.name || 'System', staff: req.staff?._id, action, target: String(target ?? ''), detail, ip: req.ip }).catch((e) =>
    console.error('audit', e.message),
  );
}

/** Tell all Super admins about something they should look at. At most once an hour for the same thing. */
export async function warnOwners(key, subject, body) {
  try {
    if (!(await hit(`warn:${key}`, 1, 60))) return;
    for (const s of await Staff.find({ role: 'super', active: true }).select('email').lean()) await sendMail({ to: s.email, subject, body });
  } catch (e) {
    console.error('warn', e.message);
  }
}
