'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import Dialog from './Dialog';
import Field from './Field';
import Picture from './Picture';
import Stars from './Stars';
import Totals from './Totals';
import { payOnline } from './pay';
import { takeKey } from './useLinkKey';
import { api } from '@/lib/client';
import { day, money, time } from '@/lib/format';

export default function OrderView({ number, options, settings, words }) {
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  const [fresh, setFresh] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState('');
  const [form, setForm] = useState({});
  const [told, setTold] = useState('');

  const load = useCallback(async () => setOrder((await api(`/orders/${number}`)).order), [number]);
  useEffect(() => {
    setFresh(new URLSearchParams(location.search).has('new'));
    // The link from an email carries a key: trade it for a cookie
    const key = takeKey();
    (key ? api(`/orders/${number}/open`, { body: { key } }).catch(() => {}) : Promise.resolve()).then(load).catch((e) => setError(e.message));
    const again = () => document.visibilityState === 'visible' && load().catch(() => {});
    document.addEventListener('visibilitychange', again);
    return () => document.removeEventListener('visibilitychange', again);
  }, [number, load]);

  if (error) return <div className="wrap page empty"><h1>We cannot open this order</h1><p>Use the link from our email, sign in, or look it up with your order number and mobile number.</p><Link className="btn" href="/track">Look up an order</Link></div>;
  if (!order) return <div className="wrap page"><h1>Order {number}</h1><p role="status">Loading</p></div>;

  const act = async (fn, after) => {
    setBusy(true);
    setTold('');
    try {
      const r = await fn();
      if (r?.order) setOrder(r.order);
      after?.(r);
    } catch (e) {
      setTold(e.message);
      load().catch(() => {});
    }
    setBusy(false);
  };
  const pay = () => act(async () => { const o = await payOnline(number); return o ? { order: o } : null; }, (r) => r && setFresh(true));
  const testPay = () => act(() => api(`/orders/${number}/test-payment`, { method: 'POST' }), () => setFresh(true));
  /** Changes need a code from the email, unless the order was placed in this browser or by this account. */
  const sendCode = () => act(() => api(`/orders/${number}/code`, { method: 'POST' }), () => setForm((f) => ({ ...f, codeSent: true })));
  const open = (name, start) => {
    setTold('');
    setForm(start);
    setDialog(order.access >= 3 ? name : 'code');
  };
  const closed = ['Cancelled', 'Refunded'].includes(order.statusName);
  const online = options.payments.some((p) => p.id === 'razorpay');
  const test = options.payments.some((p) => p.id === 'test');
  return (
    <div className="wrap page">
      <h1>{fresh ? words?.done?.title || 'Thank you. Your order is in.' : `Order ${order.number}`}</h1>
      {fresh ? <p className="lead" style={{ margin: '-16px 0 28px' }}>{words?.done?.text} Your order number is <b>{order.number}</b>.</p> : null}
      {order.payment.canPay ? (
        <div className="note row" style={{ marginBottom: 28 }}>
          <span>This order is waiting for your payment of {money(order.totals.total)}. We keep it for half an hour.</span>
          <span style={{ display: 'flex', gap: 8 }}>
            {online ? <button type="button" className="btn small" onClick={pay} disabled={busy}>Pay now</button> : null}
            {test ? <button type="button" className="btn small line" onClick={testPay} disabled={busy}>Test payment</button> : null}
          </span>
        </div>
      ) : null}
      {told ? <p className="note bad" role="alert" style={{ marginBottom: 28 }}>{told}</p> : null}
      <div className="cols">
        <div>
          <section className="block">
            <div className="row"><h2>{order.statusName}</h2>{closed || order.status === 'delivered' ? null : <span className="small-text">Expected {day(order.eta.from)} to {day(order.eta.to)}</span>}</div>
            {order.shipment ? <p className="note">{order.shipment.courier}{order.shipment.tracking ? `, tracking number ${order.shipment.tracking}` : ''}. {order.shipment.status}. {order.shipment.url ? <a href={order.shipment.url} rel="noopener noreferrer" target="_blank">Follow the parcel</a> : null}</p> : null}
            {closed ? <p>{order.payment.refunded ? `${money(order.payment.refunded)} has gone back to you. It arrives within 5 to 7 working days.` : 'This order is closed.'}</p> : (
              <ol className="flow">{order.steps.map((s) => <li key={s.key} className={s.done ? 'done' : ''}><span>{s.name}</span>{s.at && s.done ? <time dateTime={s.at}>{time(s.at)}</time> : null}</li>)}</ol>
            )}
          </section>
          <section className="block">
            <h2>What you ordered</h2>
            <div>
              {order.items.map((i) => (
                <article className="line-item" key={i.id}>
                  <Picture src={i.image} alt={i.name} sizes="148px" />
                  <div>
                    <h3><Link href={`/${i.slug}`}>{i.name}</Link></h3>
                    <p className="small-text">{i.option}</p>
                    <p className="small-text">{i.sizeText}{i.sizeText ? ', ' : ''}{i.qty}x</p>
                    {i.note ? <p className="small-text">Note: {i.note}</p> : null}
                    {order.canReview ? <button type="button" className="link small-text" onClick={() => { setForm({ product: i.slug, rating: 5 }); setDialog('review'); }}>Write a review</button> : null}
                  </div>
                  <p className="right num">{money(i.lineTotal)}</p>
                </article>
              ))}
            </div>
          </section>
          {order.returns.length ? <section className="block"><h2>Your requests</h2>{order.returns.map((r, n) => <p key={n} className="row"><span>{r.reason}, {day(r.at)}</span><span className="state">{r.status}</span></p>)}</section> : null}
        </div>
        <aside className="sum">
          <h2>Summary</h2>
          <Totals totals={order.totals} coupon={order.coupon} delivery={order.delivery} />
          {order.shipTo ? <div className="small-text"><b>Delivery to</b><p>{order.shipTo.name}<br />{order.shipTo.line1}{order.shipTo.line2 ? <><br />{order.shipTo.line2}</> : null}<br />{order.shipTo.city} {order.shipTo.pin}, {order.shipTo.state}</p></div> : <button type="button" className="link small-text" onClick={() => open('code', {})}>Show the address, pay or change the order</button>}
          <div className="small-text"><b>Payment</b><p>{{ razorpay: 'Paid online', cod: 'Cash on delivery', test: 'Test payment', manual: 'Bank or UPI transfer' }[order.payment.method]}, {{ pending: order.payment.method === 'cod' ? 'due on delivery' : 'waiting', paid: 'received', 'partly-refunded': 'partly paid back', refunded: 'paid back', failed: 'failed' }[order.payment.status]}</p></div>
          {order.canReview && settings.returns?.on ? <button type="button" className="btn line wide" onClick={() => open('return', { kind: 'return', reason: '' })}>Ask for a return</button> : null}
          {order.canCancel ? <button type="button" className="link small-text" onClick={() => open('cancel', {})}>Cancel this order</button> : null}
          <div className="small-text"><b>{words?.help?.title}</b><p>{words?.help?.text} <a href={`tel:${settings.seller.phone?.replace(/\s/g, '')}`}>{settings.seller.phone}</a></p></div>
        </aside>
      </div>

      <Dialog title="Is it you?" open={dialog === 'code'} onClose={() => setDialog('')}>
        <p>To protect your order we send a code to the email address it was placed with.</p>
        {form.codeSent ? (
          <form className="form" onSubmit={(e) => { e.preventDefault(); act(() => api(`/orders/${number}/confirm`, { body: { code: form.code || '' } }), () => setDialog('')); }}>
            <Field label="Code from the email" value={form.code || ''} onChange={(e) => setForm({ ...form, code: e.target.value.replace(/\D/g, '') })} inputMode="numeric" autoComplete="one-time-code" maxLength={6} hint="It works for 15 minutes" />
            <button className="btn" disabled={busy || form.code?.length !== 6}>Go on</button>
            <button type="button" className="link small-text" disabled={busy} onClick={sendCode}>Send a new code</button>
          </form>
        ) : <button type="button" className="btn" disabled={busy} onClick={sendCode}>Send me the code</button>}
        {told ? <p className="err" role="alert">{told}</p> : null}
      </Dialog>
      <Dialog title="Cancel this order" open={dialog === 'cancel'} onClose={() => setDialog('')}>
        <p>{order.payment.status === 'paid' ? 'We stop the order and pay your money back.' : 'We stop the order.'} This cannot be undone.</p>
        <Field label="Why, if you want to tell us" as="textarea" value={form.reason || ''} onChange={(e) => setForm({ reason: e.target.value })} maxLength={300} />
        <button type="button" className="btn" disabled={busy} onClick={() => act(() => api(`/orders/${number}/cancel`, { body: { reason: form.reason || '' } }), () => setDialog(''))}>Cancel the order</button>
        {told ? <p className="err">{told}</p> : null}
      </Dialog>
      <Dialog title="Ask for a return" open={dialog === 'return'} onClose={() => setDialog('')}>
        <p>{settings.returns?.text}</p>
        <Field label="What would you like?" as="select" value={form.kind || 'return'} onChange={(e) => setForm({ ...form, kind: e.target.value })}><option value="return">Give it back</option><option value="exchange">Another size or a new pair</option><option value="repair">A repair</option></Field>
        <Field label="Reason" as="select" value={form.reason || ''} onChange={(e) => setForm({ ...form, reason: e.target.value })}><option value="">Choose</option>{options.returnReasons.map((r) => <option key={r}>{r}</option>)}</Field>
        <Field label="Tell us more" as="textarea" value={form.text || ''} onChange={(e) => setForm({ ...form, text: e.target.value })} maxLength={1000} />
        <button type="button" className="btn" disabled={busy || !form.reason} onClick={() => act(() => api(`/orders/${number}/returns`, { body: form }), () => setDialog(''))}>Send the request</button>
        {told ? <p className="err">{told}</p> : null}
      </Dialog>
      <Dialog title="Write a review" open={dialog === 'review'} onClose={() => { setDialog(''); setTold(''); }}>
        {form.sent ? <p role="status">Thank you. Your review appears after the shop has read it.</p> : (
          <>
            <Field label="Stars" as="select" value={form.rating || 5} onChange={(e) => setForm({ ...form, rating: Number(e.target.value) })}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n}</option>)}</Field>
            <Stars value={form.rating || 5} size={22} />
            <Field label="Your review" as="textarea" value={form.text || ''} onChange={(e) => setForm({ ...form, text: e.target.value })} maxLength={2000} />
            <button type="button" className="btn" disabled={busy} onClick={() => act(() => api('/account/reviews', { body: { order: order.number, product: form.product, rating: form.rating, text: form.text || '' } }), () => setForm({ sent: true }))}>Send the review</button>
            {told ? <p className="err">{told} {told.includes('sign in') ? <Link href="/account">Sign in</Link> : null}</p> : null}
          </>
        )}
      </Dialog>
    </div>
  );
}
