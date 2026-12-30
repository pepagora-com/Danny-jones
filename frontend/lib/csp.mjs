const production = process.env.NODE_ENV === 'production';

/** Pages with personal data. Only scripts with the nonce of this one answer run there (see proxy.js). */
export const PRIVATE = ['admin', 'checkout', 'order', 'account', 'track'];
export const isPrivate = (path) => PRIVATE.includes(path.split('/')[1]);

/**
 * The other pages are made ahead of time, so their inline scripts from Next.js cannot carry a nonce.
 * Razorpay and Google Tag Manager are the only outside hosts. Tag Manager also runs at the
 * checkout, to count sales, but on no other private page.
 */
export function csp({ nonce, google = true } = {}) {
  const tag = google ? ' https://www.googletagmanager.com' : '';
  const count = google ? ' https://*.google-analytics.com https://*.analytics.google.com' : '';
  return [
    "default-src 'self'",
    `script-src 'self' ${nonce ? `'nonce-${nonce}'` : "'unsafe-inline'"} 'wasm-unsafe-eval'${production ? '' : " 'unsafe-eval'"} https://checkout.razorpay.com${tag}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: https://*.razorpay.com${tag}${google ? ' https://*.google-analytics.com' : ''}`,
    "font-src 'self' data:",
    `connect-src 'self' data: blob:${production ? '' : ' ws:'} https://*.razorpay.com https://lumberjack.razorpay.com${tag}${count}`,
    `frame-src https://api.razorpay.com https://checkout.razorpay.com${tag}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://api.razorpay.com",
    "frame-ancestors 'none'",
  ].join('; ');
}
