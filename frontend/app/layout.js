import localFont from 'next/font/local';
import Script from 'next/script';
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
        {gtmId ? <Script id="gtm" strategy="lazyOnload">{`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s);j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i;f.parentNode.insertBefore(j,f)})(window,document,'script','dataLayer','${gtmId}')`}</Script> : null}
        {gaId && !gtmId ? (
          <>
            <Script src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`} strategy="lazyOnload" />
            <Script id="ga" strategy="lazyOnload">{`window.dataLayer=window.dataLayer||[];window.gtag=function(){dataLayer.push(arguments)};gtag('js',new Date());gtag('config','${gaId}')`}</Script>
          </>
        ) : null}
      </body>
    </html>
  );
}
