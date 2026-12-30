/**
 * Runs once when the server starts. Next.js forgets on a restart which pages the
 * admin has changed, and would show the state of the last build. So every start
 * marks all shop pages as old: they are built anew at their next visit.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs' || process.env.NODE_ENV !== 'production' || process.env.NEXT_PHASE === 'phase-production-build') return;
  const port = process.env.PORT || 3000;
  const refresh = async (left) => {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/internal/revalidate`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.REVALIDATE_SECRET}` },
        body: JSON.stringify({ tags: ['catalog', 'site'] }),
      });
      if (res.ok) return;
      console.error('refresh after start', res.status);
    } catch {
      // the server is not listening yet
    }
    if (left) setTimeout(refresh, 1000, left - 1).unref();
  };
  setTimeout(refresh, 500, 20).unref();
}
