import { config } from '../config.js';
import { Audit } from '../models/index.js';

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

export function record(req, action, target, detail) {
  return Audit.create({ by: req.staff?.name || 'System', staff: req.staff?._id, action, target: String(target ?? ''), detail, ip: req.ip }).catch((e) =>
    console.error('audit', e.message),
  );
}
