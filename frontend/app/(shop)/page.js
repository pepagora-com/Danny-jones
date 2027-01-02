import Image from 'next/image';
import Link from 'next/link';
import HomeHero from '@/components/HomeHero';
import HomeTabs from '@/components/HomeTabs';
import Picture from '@/components/Picture';
import ProductCard from '@/components/ProductCard';
import Stars from '@/components/Stars';
import { getHome, getSite } from '@/lib/api';
import { meta } from '@/lib/seo';
import { money } from '@/lib/format';

export async function generateMetadata() {
  const { seo } = await getHome();
  return meta({ title: seo.title, description: seo.description, path: '/' });
}

const Designs = ({ rows }) => (
  <div className="grid three">
    {rows.map((f) => (
      <article className="card" key={f.key}>
        <Link className="card-link" href={`/studio/${f.product.slug}?featured=${f.key}`} prefetch={false} rel="nofollow">
          <Picture src={f.image} alt={f.alt || `${f.name}, a custom ${f.product.name}`} sizes="(max-width: 700px) 50vw, 420px" />
          <span className="card-row"><h3 className="card-name">{f.name}</h3><span className="card-price">{money(f.price)}</span></span>
          <span className="card-note">{f.product.name}</span>
        </Link>
      </article>
    ))}
  </div>
);

export default async function Home() {
  const [{ content: t, products, featured, reviews }, site] = await Promise.all([getHome(), getSite()]);
  const custom = products.filter((p) => p.kind === 'custom');
  const groups = site.categories.map((c) => ({ ...c, rows: custom.filter((p) => p.type === c.key) })).filter((g) => g.rows.length);
  const hero = custom.find((p) => p.slug === 'swan-neck-oxford-shoes') || custom[0];
  const best = products.filter((p) => p.bestSeller).slice(0, 4);
  const fresh = products.filter((p) => p.fresh).slice(0, 4);
  const trending = featured.filter((f) => f.tags?.includes('trending')).slice(0, 6);
  const shown = featured.filter((f) => f.tags?.includes('featured') && !trending.includes(f)).slice(0, 6);
  const shop = `/${site.slugs.shop}`;
  const byKey = Object.fromEntries(site.categories.map((c) => [c.key, c]));
  const court = products.find((p) => p.slug === 'custom-court-sneakers') || hero;
  return (
    <>
      {hero ? <HomeHero text={t.hero} product={hero} shopHref={shop} readyHref={`/${site.slugs.ready}`} /> : null}

      <section className="sec wrap">
        <div className="sec-head">
          <div><h2>{t.pick.title}</h2><p>{t.pick.text}</p></div>
          <Link href={shop}>See all {products.length} products</Link>
        </div>
        <HomeTabs names={groups.map((g) => g.name)}>
          {groups.map((g) => <div key={g.key} className="grid">{g.rows.map((p) => <ProductCard key={p.slug} product={p} plain />)}</div>)}
        </HomeTabs>
      </section>

      <section className="dark sec">
        <div className="wrap apart">
          <div>
            <h2>{t.apart.title.replace('{n}', '49')}</h2>
            <p>{t.apart.text}</p>
            <ul>
              {[['Upper', 14], ['Sole', 10], ['Lining', 6], ['Lacing', 5], ['Tongue and branding', 7], ['Finishing details', 7]].map(([n, c]) => <li key={n}><span>{n}</span><span>{c} parts</span></li>)}
            </ul>
            <Link className="btn light" href={`/studio/${court.slug}`} rel="nofollow">{t.apart.cta}</Link>
          </div>
          <Image src={t.apart.img} alt={t.apart.imgAlt || 'A Milano Court sneaker taken apart into its layers'} width={1200} height={1140} sizes="(max-width: 820px) 100vw, 560px" />
        </div>
      </section>

      <section className="sec wrap">
        <div className="sec-head"><h2>{t.how.title}</h2></div>
        <ol className="steps">
          {[1, 2, 3, 4].map((n) => <li key={n}><span>{n}</span><h3>{t.how[`t${n}`]}</h3><p>{t.how[`p${n}`]}</p></li>)}
        </ol>
      </section>

      {trending.length ? (
        <section className="sec wrap" style={{ paddingTop: 0 }}>
          <div className="sec-head"><div><h2>{t.trend.title}</h2><p>{t.trend.text}</p></div></div>
          <Designs rows={trending} />
        </section>
      ) : null}

      <section className="band sec">
        <div className="wrap">
          <div className="sec-head"><h2>{t.sets.title}</h2></div>
          <div className="sets">
            {['dress', 'boots', 'sneakers', 'slippers'].map((k, i) => byKey[k] ? (
              <Link className="set" key={k} href={`/${byKey[k].slug}`}>
                <Picture src={t.sets[`i${i + 1}`]} alt={t.sets[`i${i + 1}Alt`] || ''} />
                <h3>{t.sets[`t${i + 1}`]}</h3>
                <p>{t.sets[`p${i + 1}`]}</p>
              </Link>
            ) : null)}
          </div>
        </div>
      </section>

      {best.length ? (
        <section className="sec wrap">
          <div className="sec-head"><h2>{t.best.title}</h2></div>
          <div className="grid">{best.map((p) => <ProductCard key={p.slug} product={p} look={p.kind === 'custom' ? p.firstLook : undefined} />)}</div>
        </section>
      ) : null}
      {fresh.length ? (
        <section className="sec wrap" style={{ paddingTop: 0 }}>
          <div className="sec-head"><h2>{t.fresh.title}</h2></div>
          <div className="grid">{fresh.map((p) => <ProductCard key={p.slug} product={p} look={p.kind === 'custom' ? p.firstLook : undefined} />)}</div>
        </section>
      ) : null}

      <section className="band sec">
        <div className="wrap story">
          <div>
            <h2>{t.story.title}</h2>
            <p>{t.story.text}</p>
            <p>{t.story.text2}</p>
          </div>
          <Image src={t.story.img} alt={t.story.imgAlt || 'A pair of cognac Oxford shoes with a burnished toe'} width={1500} height={1000} sizes="(max-width: 820px) 100vw, 640px" />
        </div>
      </section>

      {shown.length ? (
        <section className="sec wrap">
          <div className="sec-head"><div><h2>{t.feat.title}</h2></div></div>
          <Designs rows={shown} />
        </section>
      ) : null}
      {reviews.length ? (
        <section className="sec wrap" style={{ paddingTop: shown.length ? 0 : undefined }}>
          <div className="sec-head"><h2>{t.reviews.title}</h2></div>
          <div className="grid three">
            {reviews.map((r, i) => <figure key={i}><Stars value={r.rating} /><blockquote style={{ margin: '8px 0' }}>{r.text}</blockquote><figcaption className="small-text">{r.name}{r.product ? <>, <Link href={`/${r.product.slug}`}>{r.product.name}</Link></> : null}</figcaption></figure>)}
          </div>
        </section>
      ) : null}
    </>
  );
}
