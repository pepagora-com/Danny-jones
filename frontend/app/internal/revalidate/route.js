import { createHash, timingSafeEqual } from 'node:crypto';
import { revalidateTag } from 'next/cache';

const hash = (s) => createHash('sha256').update(String(s)).digest();
/** The API calls this after a change in the admin. Nginx does not pass it on from outside. */
export async function POST(req) {
  const secret = process.env.REVALIDATE_SECRET;
  const given = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  if (!secret || !timingSafeEqual(hash(given), hash(secret))) return Response.json({ error: 'refused' }, { status: 401 });
  const { tags } = await req.json().catch(() => ({}));
  const ok = (Array.isArray(tags) ? tags : []).filter((t) => ['catalog', 'site'].includes(t));
  for (const t of ok) revalidateTag(t, { expire: 0 });
  return Response.json({ done: ok });
}
