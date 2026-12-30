import localFont from 'next/font/local';
import Analytics from '@/components/Analytics';
import { getSite, SITE } from '@/lib/api';
import './globals.css';

const inter = localFont({ src: './fonts/inter.woff2', variable: '--inter', display: 'swap', weight: '100 900' });

export async function generateMetadata() {
  const site = await getSite();
  const code = site.settings.seo?.googleVerification;
  return {
    metadataBase: new URL(SITE),
    title: 'Danny & Jones',
    applicationName: 'Danny & Jones',
    formatDetection: { telephone: false },
    icons: { icon: [{ url: '/icon.svg', type: 'image/svg+xml' }, { url: '/icon-192.png', sizes: '192x192' }], apple: '/apple-touch-icon.png' },
    ...(code ? { verification: { google: code } } : {}),
  };
}
export const viewport = { themeColor: '#ffffff', width: 'device-width', initialScale: 1 };

export default async function RootLayout({ children }) {
  const { settings } = await getSite();
  const { gtmId, gaId } = settings.seo || {};
  return (
    <html lang="en-IN" className={inter.variable}>
      <body>
        {children}
        {gtmId || gaId ? <Analytics gtmId={gtmId} gaId={gaId} /> : null}
      </body>
    </html>
  );
}
