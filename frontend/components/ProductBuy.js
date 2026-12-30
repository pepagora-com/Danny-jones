'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useBag } from './Bag';
import Icon from './icons';
import Picture from './Picture';
import Stage3D from './Stage3D';
import SizePicker from './SizePicker';
import { api, track } from '@/lib/client';
import { day, money } from '@/lib/format';

export default function ProductBuy({ product: p, title, chart, words, rating, taxInclusive }) {
  const custom = p.kind === 'custom';
  const bag = useBag();
  const router = useRouter();
  const [look, setLook] = useState(p.firstLook);
  const [view, setView] = useState(0);
  const [size, setSize] = useState(null);
  const [width, setWidth] = useState(p.widths[0]?.key || '');
  const [need, setNeed] = useState('');
  const [added, setAdded] = useState(false);
  const sizes = useRef(null);

  // ?look=2 comes from the shop, from Google and from shared links
  useEffect(() => {
    const n = Number(new URLSearchParams(location.search).get('look') ?? NaN);
    if (p.looks.some((l) => l.index === n)) setLook(n);
    track('view_item', { currency: 'INR', value: p.price, items: [{ item_id: p.sku, item_name: p.name, price: p.price }] });
  }, [p]);
  useEffect(() => {
    if (!added) return;
    const t = setTimeout(() => setAdded(false), 6000);
    return () => clearTimeout(t);
  }, [added]);

  const chosen = p.looks.find((l) => l.index === look);
  const base = custom ? p.lookPrices[look] : p.price;
  const price = base + (p.widths.find((w) => w.key === width)?.fee || 0);
  const pictures = useMemo(() => (custom ? (look === 0 ? p.images : [{ url: chosen.image, alt: `${p.name}, ${chosen.name}` }]) : p.images), [custom, look, p, chosen]);
  const shown = pictures[view] || pictures[0];
  const left = p.stock.find((s) => s.look === (custom ? look : 0) && s.size === String(size ?? ''))?.qty || 0;
  const onShelf = left > 0 && (!custom || ['D', '35', '40'].includes(width));
  const soldOut = !custom && (p.sizes.length ? size != null && !left : !left);
  const when = onShelf ? p.delivery.ready : p.delivery.custom;
  const wished = bag.me?.wishlist?.some((w) => w.product === p.id);

  const pick = (n) => {
    setLook(n);
    setView(0);
    const url = new URL(location.href);
    url.searchParams.set('look', n);
    history.replaceState(history.state, '', url);
  };
  const add = () => {
    if (p.sizes.length && size == null) {
      setNeed('Choose your size first.');
      sizes.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    bag.add({ product: p.slug, look: custom ? look : 0, size, width: width || undefined, qty: 1, name: p.name, option: chosen?.name || '', image: shown?.url || '', type: p.type, price, sku: p.sku });
    setAdded(true);
  };
  const wish = async () => {
    if (!bag.me) return router.push('/account');
    try {
      await api(`/account/wishlist/${p.slug}`, { method: 'PUT' });
      bag.setMe((await api('/account/me')).me);
    } catch (e) {
      setNeed(e.message);
    }
  };

  const picture = <Picture className="full" src={shown?.url} alt={shown?.alt || p.name} priority sizes="(max-width: 820px) 100vw, 600px" />;
  return (
    <div className="prod">
      <div className="gallery">
        {custom ? <Stage3D slug={p.slug} look={look}>{picture}</Stage3D> : <div className="stage">{picture}</div>}
        {pictures.length > 1 ? (
          <div className="thumbs" role="group" aria-label="Pictures">
            {pictures.map((x, i) => <button key={x.url} type="button" aria-pressed={i === view} onClick={() => setView(i)}><Picture src={x.url} alt={x.alt} sizes="96px" /></button>)}
          </div>
        ) : null}
      </div>
      <div className="buy">
        <div>
          <p className="sku">{p.sku}</p>
          <h1>{title}</h1>
          <p className="lead">{p.description || p.line}</p>
          {rating}
        </div>
        <div>
          <p className="price">{money(price)}{p.comparePrice && !custom ? <s>{money(p.comparePrice)}</s> : null}</p>
          <p className="small-text">{taxInclusive ? 'Includes GST' : 'GST is added at the checkout'}. {p.delivery.fee ? `Delivery ${money(p.delivery.fee)}` : 'Free delivery'}</p>
        </div>
        {p.looks.length > 1 ? (
          <div>
            <p className="label">Look: {chosen?.name}</p>
            <div className="looks" role="group" aria-label="Looks">
              {p.looks.map((l) => <button key={l.index} type="button" aria-pressed={l.index === look} onClick={() => pick(l.index)}><Picture src={l.image} alt={l.name} sizes="120px" /></button>)}
            </div>
          </div>
        ) : null}
        <div ref={sizes}>
          <SizePicker product={p} chart={chart} size={size} onSize={(s) => { setSize(s); setNeed(''); }} width={width} onWidth={setWidth} closed={custom ? [] : p.sizes.filter((s) => !p.stock.some((x) => x.size === String(s)))} />
        </div>
        <p className="err" role="alert">{need}</p>
        <div className={`buy-acts ${custom ? '' : 'plain'}`}>
          {custom ? <Link className="btn wide" href={`/studio/${p.slug}?look=${look}`} rel="nofollow" prefetch={false}>{words.make}</Link> : null}
          <button type="button" className={`btn ${custom ? 'line' : ''}`} onClick={add} disabled={soldOut}>{soldOut ? 'Sold out' : custom ? words.add : 'Add to bag'}</button>
          <button type="button" className="btn line" onClick={wish} aria-pressed={!!wished}><Icon name="mark" size={18} filled={wished} />{wished ? 'On your wishlist' : 'Wishlist'}</button>
        </div>
        {soldOut ? null : <p className="when" suppressHydrationWarning><Icon name="calendar" />Delivered between {day(when.from)} and {day(when.to)}{onShelf ? ', from our shelf' : ''}</p>}
      </div>
      {added ? <div className="added" role="status"><span>Added to your bag.</span><Link className="btn light small" href="/bag">Open the bag</Link></div> : null}
    </div>
  );
}
