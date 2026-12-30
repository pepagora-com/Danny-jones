import { NextResponse } from 'next/server';
import { csp } from './lib/csp.mjs';

/** Private pages: Next.js puts this nonce on its own scripts, and the browser refuses all others. */
export function proxy(request) {
  const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64');
  const policy = csp({ nonce, google: request.nextUrl.pathname === '/checkout' });
  const headers = new Headers(request.headers);
  headers.set('content-security-policy', policy);
  const res = NextResponse.next({ request: { headers } });
  res.headers.set('content-security-policy', policy);
  return res;
}
export const config = { matcher: ['/admin/:path*', '/checkout/:path*', '/order/:path*', '/account/:path*', '/track/:path*'] };
