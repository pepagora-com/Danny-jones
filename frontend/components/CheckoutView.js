'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { toLines, useBag } from './Bag';
import { couponStore } from './BagView';
import AddressFields from './AddressFields';
import Field from './Field';
import Picture from './Picture';
import Totals from './Totals';
import useQuote from './useQuote';
import { payOnline } from './pay';
import { api, track } from '@/lib/client';
import { money } from '@/lib/format';

export default function CheckoutView({ options, slugs }) {
  const bag = useBag();
  const router = useRouter();
  const [who, setWho] = useState({ name: '', email: '', phone: '' });
  const [to, setTo] = useState({});
  const [bill, setBill] = useState(null);
  const [shipping, setShipping] = useState();
  const [payment, setPayment] = useState(options.payments[0]?.id || '');
  const [coupon, setCoupon] = useState('');
  const [errors, setErrors] = useState({});
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const attempt = useRef('');
  const form = useRef(null);
  const { quote, error } = useQuote(bag.items, { coupon, shipping, state: to.state });

  useEffect(() => { setCoupon(couponStore.get()); }, []);
  useEffect(() => {
    if (!bag.me) return;
    setWho((w) => ({ name: w.name || bag.me.name || '', email: w.email || bag.me.email || '', phone: w.phone || bag.me.phone || '' }));
    const a = bag.me.addresses?.find((x) => x.main) || bag.me.addresses?.[0];
    if (a) setTo((t) => (t.line1 ? t : { name: a.name, line1: a.line1, line2: a.line2, city: a.city, state: a.state, pin: a.pin }));
  }, [bag.me]);
  // A changed order is a new order; pressing the button twice is not
  useEffect(() => { attempt.current = crypto.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36) + 'xxxxxxxx'; }, [bag.items, coupon, shipping, payment]);

  if (!bag.ready || busy === 'done') return <div className="wrap page"><h1>Checkout</h1></div>;
  if (!bag.items.length) return <div className="wrap page empty"><h1>Your bag is empty</h1><p>Put something in it first.</p><Link className="btn" href={`/${slugs.shop}`}>See the shoes</Link></div>;

  const cannotCod = (p) => p.id === 'cod' && p.max && quote && quote.totals.total > p.max;
  const submit = async (e) => {
    e.preventDefault();
    if (busy || !quote) return;
    setBusy(true);
    setProblem('');
    setErrors({});
    let placed;
    try {
      track('add_payment_info', { currency: 'INR', value: quote.totals.total, payment_type: payment });
      placed = await api('/orders', { body: { items: toLines(bag.items), coupon, shipping, customer: who, shipTo: to, billTo: bill, payment, expectedTotal: quote.totals.total, idempotencyKey: attempt.current } });
    } catch (x) {
      setErrors(x.fields);
      setProblem(x.message);
      setBusy(false);
      requestAnimationFrame(() => form.current?.querySelector('[aria-invalid]')?.focus());
      return;
    }
    // From here on the order exists: whatever happens, its page is the place to go on
    setBusy('done');
    bag.clear();
    couponStore.set('');
    try { sessionStorage.setItem(`dj.order.${placed.number}`, placed.key); } catch { /* private mode */ }
    let paid = payment === 'cod';
    try {
      if (payment === 'razorpay') paid = !!(await payOnline(placed.number, placed.key));
      if (payment === 'test') paid = !!(await api(`/orders/${placed.number}/test-payment?key=${placed.key}`, { method: 'POST' }));
    } catch { /* the order page offers the payment again */ }
    if (paid) track('purchase', { transaction_id: placed.number, currency: 'INR', value: placed.total });
    router.push(`/order/${placed.number}?key=${placed.key}${paid ? '&new=1' : ''}`);
  };
  const w = (key, label, more) => <Field label={label} name={key} value={who[key]} onChange={(e) => setWho({ ...who, [key]: e.target.value })} error={errors[`customer.${key}`]} required {...more} />;
  const button = payment === 'razorpay' ? 'Pay' : 'Place the order,';
  return (
    <div className="wrap page">
      <h1>Checkout</h1>
      <form className="cols" onSubmit={submit} noValidate ref={form}>
        <div>
          <section className="block">
            <div className="row"><h2>Contact</h2>{bag.me === null ? <Link href="/account?next=/checkout" className="small-text">I have an account</Link> : null}</div>
            {w('name', 'Full name', { autoComplete: 'name' })}
            <div className="two">
              {w('email', 'Email', { type: 'email', autoComplete: 'email' })}
              {w('phone', 'Mobile number', { type: 'tel', autoComplete: 'tel', inputMode: 'tel' })}
            </div>
          </section>
          <section className="block">
            <h2>Delivery address</h2>
            <AddressFields value={to} onChange={setTo} errors={errors} states={options.states} prefix="shipTo." />
            <label className="check"><input type="checkbox" checked={!!bill} onChange={(e) => setBill(e.target.checked ? {} : null)} />I need an invoice with another address or a GSTIN</label>
            {bill ? (
              <div className="form">
                <Field label="GSTIN, if you have one" name="billTo.gstin" value={bill.gstin || ''} onChange={(e) => setBill({ ...bill, gstin: e.target.value.toUpperCase() })} error={errors['billTo.gstin']} maxLength={15} />
                <AddressFields value={bill} onChange={setBill} errors={errors} states={options.states} prefix="billTo." />
              </div>
            ) : null}
          </section>
          {quote?.methods.length > 1 ? (
            <section className="block">
              <h2>Delivery</h2>
              {quote.methods.map((m) => <label className="choice" key={m.id}><input type="radio" name="shipping" checked={(shipping || quote.delivery.id) === m.id} onChange={() => setShipping(m.id)} /><span>{m.name}<small>{m.days[0]} to {m.days[1]} days after your order is ready</small></span><b className="num">{m.fee ? money(m.fee) : 'Free'}</b></label>)}
            </section>
          ) : null}
          <section className="block">
            <h2>Payment</h2>
            {options.payments.length ? options.payments.map((p) => <label className="choice" key={p.id}><input type="radio" name="payment" disabled={!!cannotCod(p)} checked={payment === p.id} onChange={() => setPayment(p.id)} /><span>{p.name}<small>{cannotCod(p) ? `Possible up to ${money(p.max)}` : p.note}</small></span></label>) : <p className="note bad">The shop is not taking orders online right now. Please call us.</p>}
          </section>
        </div>
        <aside className="sum">
          <h2>Your order</h2>
          {bag.items.map((i) => (
            <div key={i.key} style={{ display: 'grid', gridTemplateColumns: '72px 1fr', gap: 12, alignItems: 'center' }}>
              <Picture src={i.image} alt="" sizes="96px" />
              <p className="small-text"><b style={{ color: 'var(--ink)' }}>{i.name}</b><br />{i.option}{i.size ? `, size ${i.size}` : ''}, {i.qty}x</p>
            </div>
          ))}
          {quote ? <Totals totals={quote.totals} coupon={quote.coupon} eta={quote.eta} delivery={quote.delivery} /> : null}
          {problem || error ? <p className="note bad" role="alert">{problem || error}</p> : null}
          <button className="btn wide" disabled={!!busy || !quote || !payment || quote.lines.some((l) => l.problem)}>{busy ? 'One moment' : quote ? `${button} ${money(quote.totals.total)}` : 'One moment'}</button>
          <p className="small-text">By ordering you accept our <Link href="/terms-and-conditions">terms</Link> and <Link href="/privacy-policy">privacy policy</Link>.</p>
        </aside>
      </form>
    </div>
  );
}
