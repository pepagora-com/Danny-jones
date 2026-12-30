'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useBag } from './Bag';
import Icon from './icons';
import Picture from './Picture';
import Totals from './Totals';
import useQuote from './useQuote';
import { track } from '@/lib/client';
import { money } from '@/lib/format';

export const couponStore = {
  get: () => { try { return sessionStorage.getItem('dj.coupon') || ''; } catch { return ''; } },
  set: (v) => { try { sessionStorage.setItem('dj.coupon', v); } catch { /* private mode */ } },
};

export default function BagView({ slugs }) {
  const bag = useBag();
  const [coupon, setCoupon] = useState('');
  const [typed, setTyped] = useState('');
  useEffect(() => { const c = couponStore.get(); setCoupon(c); setTyped(c); }, []);
  const { quote, error, busy } = useQuote(bag.items, { coupon });
  const blocked = !quote || quote.lines.some((l) => l.problem);
  useEffect(() => { if (bag.ready && bag.items.length) track('view_cart', { currency: 'INR' }); }, [bag.ready]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!bag.ready) return <div className="wrap page"><h1>Your bag</h1></div>;
  if (!bag.items.length)
    return <div className="wrap page empty"><h1>Your bag is empty</h1><p>Start with a plain shoe and make it yours, or take a finished look.</p><Link className="btn" href={`/${slugs.shop}`}>Start designing</Link></div>;
  return (
    <div className="wrap page">
      <h1>Your bag</h1>
      <div className="cols">
        <div>
          {bag.items.map((i) => {
            const line = quote?.lines.find((l) => l.key === i.key);
            return (
              <article className="line-item" key={i.key}>
                <Link href={`/${i.product}`}><Picture src={i.image} alt={i.name} sizes="148px" /></Link>
                <div>
                  <h2><Link href={`/${i.product}${i.look && !i.design ? `?look=${i.look}` : ''}`}>{i.name}</Link></h2>
                  <p className="small-text">{line?.option || i.option}</p>
                  <p className="small-text">{line?.sizeText || (i.size ? `Size ${i.size}` : '')}</p>
                  {i.note ? <p className="small-text">Note: {i.note}</p> : null}
                  {line?.problem ? <p className="err" role="alert">{line.problem} Remove it to go on.</p> : null}
                  {line?.breakdown?.length > 1 ? <details className="small-text"><summary>How the price is made up</summary>{line.breakdown.map((b, n) => <p key={n} className="row" style={{ flexWrap: 'nowrap' }}><span>{b.label}</span><span className="num">{money(b.value)}</span></p>)}</details> : null}
                  <div className="line-foot">
                    <span className="qty">
                      <button type="button" className="ico" onClick={() => bag.setQty(i.key, i.qty - 1)}><Icon name="minus" size={16} /><span className="vh">One less</span></button>
                      <span aria-live="polite">{i.qty}</span>
                      <button type="button" className="ico" onClick={() => bag.setQty(i.key, i.qty + 1)}><Icon name="plus" size={16} /><span className="vh">One more</span></button>
                    </span>
                    <button type="button" className="link" onClick={() => bag.setQty(i.key, 0)}>Remove</button>
                  </div>
                </div>
                <p className="right num">{line && !line.problem ? money(line.lineTotal) : ''}</p>
              </article>
            );
          })}
        </div>
        <aside className="sum" aria-busy={busy}>
          <h2>Summary</h2>
          {quote ? <Totals totals={quote.totals} coupon={quote.coupon} eta={quote.eta} delivery={quote.delivery} /> : <p className="small-text">Working out the price</p>}
          <form className="inline-form" onSubmit={(e) => { e.preventDefault(); const c = typed.trim().toUpperCase(); setCoupon(c); couponStore.set(c); }}>
            <div className="field"><label htmlFor="coupon">Coupon code</label><input id="coupon" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" /></div>
            <button className="btn line small" style={{ minHeight: 48 }}>Use</button>
          </form>
          {quote?.coupon ? <p className={quote.coupon.error ? 'err' : 'small-text'} role="status">{quote.coupon.error || `${quote.coupon.code}: ${quote.coupon.text}`}</p> : null}
          {error ? <p className="err" role="alert">{error}</p> : null}
          {blocked ? <button type="button" className="btn wide" disabled>Go to checkout</button> : (
            // A full page load, so the checkout gets its own security rules
            // eslint-disable-next-line @next/next/no-html-link-for-pages
            <a className="btn wide" href="/checkout">Go to checkout</a>
          )}
        </aside>
      </div>
    </div>
  );
}
