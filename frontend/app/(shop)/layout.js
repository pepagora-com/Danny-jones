import BagProvider from '@/components/Bag';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import JsonLd from '@/components/JsonLd';
import { getSite } from '@/lib/api';
import { shopLd, siteLd } from '@/lib/seo';

export default async function ShopLayout({ children }) {
  const site = await getSite();
  const { settings, slugs, categories, content } = site;
  const menu = content.site?.menu || {};
  const words = { dress: menu.m2, boots: menu.m3, sneakers: menu.m4, slippers: menu.m5, belts: menu.m7 };
  const links = [
    [`/${slugs.shop}`, menu.m1 || 'Design your own'],
    ...categories.filter((c) => c.key !== 'sport').slice(0, 6).map((c) => [`/${c.slug}`, words[c.key] || c.name]),
    [`/${slugs.ready}`, menu.m6 || 'Ready made'],
  ];
  return (
    <BagProvider>
      <JsonLd data={shopLd(settings)} />
      <JsonLd data={siteLd(settings.seller.name)} />
      <Header links={links} promo={settings.promo?.on ? settings.promo.text : ''} />
      <main id="main">{children}</main>
      <Footer site={site} />
    </BagProvider>
  );
}
