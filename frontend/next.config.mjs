import { csp, PRIVATE } from './lib/csp.mjs';

const api = process.env.API_URL || 'http://127.0.0.1:4000';

export default {
  poweredByHeader: false,
  reactStrictMode: true,
  images: {
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [400, 640, 828, 1080, 1280, 1920],
    imageSizes: [96, 160, 256, 320],
    minimumCacheTTL: 2678400,
    qualities: [75, 85],
  },
  // Room for the 3D files of the admin where Nginx is not in front; Nginx has its own, tighter limits
  experimental: { proxyClientMaxBodySize: '42mb' },
  // On the server Nginx sends these paths to the API before Next.js sees them
  async rewrites() {
    return [
      { source: '/api/:path*', destination: `${api}/api/:path*` },
      { source: '/uploads/:path*', destination: `${api}/uploads/:path*` },
    ];
  },
  async headers() {
    return [
      // proxy.js sets a stricter one on the private pages
      { source: `/:path((?!(?:${PRIVATE.join('|')})(?:/|$)).*)`, headers: [{ key: 'Content-Security-Policy', value: csp() }] },
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          ...(process.env.SITE_URL?.startsWith('https://') ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000' }] : []),
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          ...(process.env.NOINDEX === 'true' ? [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] : []),
        ],
      },
      { source: '/admin/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
      { source: '/engine/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' }] },
      { source: '/images/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' }] },
    ];
  },
};
