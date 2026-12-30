import Link from 'next/link';
import Crumbs from './Crumbs';
import JsonLd from './JsonLd';
import ProductCard from './ProductCard';
import Questions from './Questions';
import { getProducts } from '@/lib/api';
import { listLd } from '@/lib/seo';

export default async function CategoryView({ page, type, mode, site }) {
  const { products } = await getProducts(`limit=200${type ? `&type=${type}` : ''}`);
  const seo = page.seo || {};
  const title = seo.h1 || page.name;
  const ready = mode === 'ready';
  const cards = ready
    ? products.flatMap((p) => (p.kind === 'custom' ? p.looks.filter((l) => !l.plain).map((l) => ({ p, look: l.index })) : []))
    : products.map((p) => ({ p }));
  return (
    <div className="wrap">
      <Crumbs items={[[mode ? title : page.name, `/${page.slug}`]]} />
      <header className="shop-head">
        <h1>{title}</h1>
        <p className="lead">{seo.about || seo.description}</p>
        <nav className="pills" aria-label="Types">
          <Link className="pill" href={`/${site.slugs.shop}`} aria-current={mode === 'shop' || mode === 'design' ? 'page' : undefined}>All</Link>
          {site.categories.map((c) => <Link key={c.key} className="pill" href={`/${c.slug}`} aria-current={c.key === type ? 'page' : undefined}>{c.name}</Link>)}
          <Link className="pill" href={`/${site.slugs.ready}`} aria-current={ready ? 'page' : undefined}>Ready made looks</Link>
        </nav>
      </header>
      {cards.length ? (
        <section className="grid" aria-label="Products">
          {cards.map(({ p, look }, i) => <ProductCard key={p.slug + (look ?? '')} product={p} plain={!ready} look={look} price={look != null ? p.lookPrices[look] : undefined} priority={i < 2} heading="h2" />)}
        </section>
      ) : <p className="note">Nothing here yet. Please look at the other types.</p>}
      <JsonLd data={listLd(products)} />
      {seo.wear || seo.qa?.length ? (
        <section className="sec advice">
          {seo.wear ? <div><h2>How to choose</h2><p>{seo.wear}</p></div> : null}
          <Questions items={seo.qa} />
        </section>
      ) : <div className="sec" />}
    </div>
  );
}
