import Link from 'next/link';
import Crumbs from './Crumbs';
import JsonLd from './JsonLd';
import ProductBuy from './ProductBuy';
import ProductCard from './ProductCard';
import Questions from './Questions';
import Stars from './Stars';
import { getOptions } from '@/lib/api';
import { commonQuestions, productLd } from '@/lib/seo';
import { day, money } from '@/lib/format';

const SOLES = 'Rubber half sole, leather sole, studded rubber, lugged rubber';

export default async function ProductView({ product: p, site }) {
  const { sizes } = await getOptions();
  const seo = p.seo || {};
  const heads = site.content.shoe?.heads || {};
  const belt = p.type === 'belts';
  const custom = p.kind === 'custom';
  const lowest = custom ? Math.min(...p.lookPrices.filter((x) => x != null)) : p.price;
  const range = p.sizes.length ? `${belt ? '' : custom ? 'UK ' : ''}${p.sizes[0]} to ${p.sizes.at(-1)}${belt ? ' inch' : custom ? ', including half sizes' : ''}` : '';
  const spec = [
    ['Product number', p.sku],
    ['Materials', custom ? p.materials.join(', ') : p.material],
    ['Colour', custom ? '' : p.colour],
    ['Sizes', range],
    ['Widths', p.widths.map((w) => w.name.toLowerCase()).join(', ')],
    ['Sole types', p.build.includes('sole') ? SOLES : ''],
    ['Construction', p.welted ? 'Goodyear welted' : ''],
    ['Made in', 'Chennai, India'],
  ].filter((r) => r[1]);
  return (
    <div className="wrap">
      <Crumbs items={[...(p.category ? [[p.category.name, `/${p.category.slug}`]] : []), [p.nick || p.name, `/${p.slug}`]]} />
      <JsonLd data={productLd(p, site.settings)} />
      <ProductBuy
        product={{ ...p, seo: undefined, more: undefined, reviews: undefined }}
        title={seo.h1 || p.name} chart={sizes} taxInclusive={site.settings.taxInclusive}
        words={{ make: site.content.shoe?.btn?.make || 'Customise this shoe', add: site.content.shoe?.btn?.add || 'Add to bag as shown' }}
        rating={p.rating?.count ? <a href="#reviews" className="when"><Stars value={p.rating.average} /> {p.rating.average} from {p.rating.count} {p.rating.count === 1 ? 'review' : 'reviews'}</a> : null}
      />
      <section className="sec prod-info">
        <div>
          <h2>About {belt ? 'this belt' : custom ? 'this shoe' : 'this product'}</h2>
          <p>{seo.about || p.description}</p>
          {seo.wear ? <><h3>Wear it with</h3><p>{seo.wear}</p></> : null}
          <h2 style={{ marginTop: 40 }}>{heads.spec || 'Specifications'}</h2>
          <table className="spec"><tbody>{spec.map(([k, v]) => <tr key={k}><th scope="row">{k}</th><td>{v}</td></tr>)}</tbody></table>
        </div>
        <Questions title={heads.qa} items={[...(seo.qa || []), ...commonQuestions(p, money(lowest))]} />
      </section>
      {p.reviews.length ? (
        <section id="reviews" style={{ paddingBottom: 72 }}>
          <h2>Customer reviews</h2>
          <div className="prose" style={{ marginTop: 20 }}>
            {p.reviews.map((r, i) => (
              <article className="review" key={i}>
                <div className="row"><Stars value={r.rating} /><span className="small-text">{r.name}, {day(r.at)}</span></div>
                <p>{r.text}</p>
                {r.reply ? <p className="small-text">Danny &amp; Jones: {r.reply}</p> : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}
      {p.more.length ? (
        <section style={{ paddingBottom: 88 }}>
          <div className="sec-head"><h2>{heads.more || 'You may also like'}</h2>{p.category ? <Link href={`/${p.category.slug}`}>See all {p.category.name.toLowerCase()}</Link> : null}</div>
          <div className="grid">{p.more.map((m) => <ProductCard key={m.slug} product={m} plain />)}</div>
        </section>
      ) : null}
    </div>
  );
}
