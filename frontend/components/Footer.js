import Link from 'next/link';
import { ConsentLink } from './Analytics';
import Newsletter from './Newsletter';

export default function Footer({ site }) {
  const { seller } = site.settings;
  const popular = [];
  const seen = new Set();
  for (const p of site.popular) if (!seen.has(p.type)) { seen.add(p.type); popular.push(p); }
  for (const p of site.popular) if (popular.length < 8 && !popular.includes(p)) popular.push(p);
  return (
    <footer className="foot">
      <div className="wrap foot-news">
        <div>
          <h2>New leathers and shoes, by email</h2>
          <p>One short email when something new arrives.</p>
        </div>
        <Newsletter />
      </div>
      <div className="wrap foot-grid">
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/logo-white.svg" alt="Danny & Jones" width="152" height="44" loading="lazy" />
          <address>{seller.address}</address>
        </div>
        <nav aria-label="Shoes">
          <h2>Shoes</h2>
          <Link href={`/${site.slugs.shop}`} prefetch={false}>All shoes</Link>
          {site.categories.map((c) => <Link key={c.key} href={`/${c.slug}`} prefetch={false}>{c.name}</Link>)}
          <Link href={`/${site.slugs.ready}`} prefetch={false}>Ready made looks</Link>
        </nav>
        <nav aria-label="Popular">
          <h2>Popular</h2>
          {popular.map((p) => <Link key={p.slug} href={`/${p.slug}`} prefetch={false}>{p.title}</Link>)}
        </nav>
        <nav aria-label="Help">
          <h2>Help</h2>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/track">Track an order</a>
          {site.footerPages.map((p) => <Link key={p.slug} href={`/${p.slug}`} prefetch={false}>{p.title}</Link>)}
          {site.settings.seo?.gtmId || site.settings.seo?.gaId ? <ConsentLink /> : null}
        </nav>
        <div className="foot-links">
          <h2>Contact</h2>
          {seller.phone ? <a href={`tel:${seller.phone.replace(/\s/g, '')}`}>{seller.phone}</a> : null}
          {seller.email ? <a href={`mailto:${seller.email}`}>{seller.email}</a> : null}
          {seller.whatsapp ? <a href={`https://wa.me/${seller.whatsapp}`} rel="noopener">WhatsApp</a> : null}
          {seller.insta ? <a href={seller.insta} rel="noopener">Instagram</a> : null}
          {seller.facebook ? <a href={seller.facebook} rel="noopener">Facebook</a> : null}
        </div>
      </div>
      <p className="wrap foot-last">{site.content.site?.foot?.line || 'Danny & Jones, Chennai'}{seller.gstin ? `. GSTIN ${seller.gstin}` : ''}</p>
    </footer>
  );
}
