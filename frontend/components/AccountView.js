'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import AddressFields from './AddressFields';
import { useBag } from './Bag';
import Field from './Field';
import Picture from './Picture';
import ProductCard from './ProductCard';
import { api } from '@/lib/client';
import { day, money } from '@/lib/format';

function SignIn() {
  const bag = useBag();
  const router = useRouter();
  const [mode, setMode] = useState('login');
  const [error, setError] = useState(null);
  const [sent, setSent] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    body.news = body.news === 'on';
    setError(null);
    try {
      const r = await api(`/account/${mode}`, { body });
      if (mode === 'forgot' || r.sent) return setSent(true);
      bag.setMe(r.me);
      const next = new URLSearchParams(location.search).get('next');
      if (next && /^\/[a-z]/.test(next)) router.push(next);
    } catch (x) {
      setError(x);
    }
  };
  return (
    <div className="wrap page">
      <h1>{{ login: 'Sign in', register: 'Create an account', forgot: 'Forgot your password?' }[mode]}</h1>
      {sent ? <p className="note" role="status">{mode === 'forgot' ? 'If there is an account with this email, a link is on its way. It works for one hour.' : 'We have sent you an email. Open the link in it to finish your account. It works for one day.'}</p> : (
        <form className="form narrow" onSubmit={submit} noValidate key={mode}>
          {mode === 'register' ? <Field label="Full name" name="name" autoComplete="name" error={error?.fields.name} required /> : null}
          <Field label="Email" name="email" type="email" autoComplete="email" error={error?.fields.email} required />
          {mode !== 'forgot' ? <Field label="Password" name="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} hint={mode === 'register' ? '8 characters or more' : ''} error={error?.fields.password} required /> : null}
          {mode === 'register' ? <label className="check"><input type="checkbox" name="news" />Tell me by email when new leathers and shoes arrive</label> : null}
          {error ? <p className="err" role="alert">{error.message}</p> : null}
          <button className="btn">{{ login: 'Sign in', register: 'Create the account', forgot: 'Send me a link' }[mode]}</button>
        </form>
      )}
      <p className="small-text" style={{ marginTop: 24, display: 'flex', gap: 20 }}>
        {['login', 'register', 'forgot'].filter((m) => m !== mode).map((m) => <button key={m} type="button" className="link" onClick={() => { setMode(m); setError(null); setSent(false); }}>{{ login: 'Sign in', register: 'Create an account', forgot: 'I forgot my password' }[m]}</button>)}
      </p>
    </div>
  );
}

const TABS = [['orders', 'Orders'], ['designs', 'Saved designs'], ['wishlist', 'Wishlist'], ['details', 'Your details']];
export default function AccountView({ options, slugs }) {
  const bag = useBag();
  const [tab, setTab] = useState('orders');
  const [data, setData] = useState({});
  const [adding, setAdding] = useState(null);
  const [errors, setErrors] = useState({});
  const [told, setTold] = useState('');
  const me = bag.me;
  useEffect(() => {
    if (!me || tab === 'details') return;
    api(`/account/${tab}`).then((r) => setData((d) => ({ ...d, [tab]: r[tab] || r.products }))).catch((e) => setTold(e.message));
  }, [me, tab]);
  if (me === undefined) return <div className="wrap page"><h1>Your account</h1></div>;
  if (!me) return <SignIn />;
  const rows = data[tab];
  const run = async (fn, ok) => {
    setTold('');
    setErrors({});
    try {
      const r = await fn();
      if (r.me) bag.setMe(r.me);
      setTold(ok);
      return true;
    } catch (x) {
      setErrors(x.fields);
      setTold(x.message);
    }
  };
  return (
    <div className="wrap page">
      <div className="row" style={{ marginBottom: 28 }}>
        <div><h1>Your account</h1><p className="lead">Signed in as {me.email}</p></div>
        <button type="button" className="btn line small" onClick={() => api('/account/logout', { method: 'POST' }).finally(() => bag.setMe(null))}>Sign out</button>
      </div>
      <div className="tabs" role="group" aria-label="Your account">{TABS.map(([k, n]) => <button key={k} type="button" aria-pressed={k === tab} onClick={() => { setTab(k); setTold(''); }}>{n}</button>)}</div>
      {tab !== 'details' && !rows ? <p role="status">{told || 'Loading'}</p> : null}
      {tab !== 'details' && rows && !rows.length ? <div className="empty"><h2>{{ orders: 'No orders yet', designs: 'No saved designs yet', wishlist: 'Your wishlist is empty' }[tab]}</h2><p>{{ orders: 'Your orders and their progress appear here.', designs: 'Press Save in the designer to keep a design here.', wishlist: 'Press Wishlist on a product to keep it here.' }[tab]}</p><Link className="btn" href={`/${slugs.shop}`}>See the shoes</Link></div> : null}
      {tab === 'orders' && rows?.length ? (
        <div className="rows">{rows.map((o) => (
          <article key={o.number} className="row">
            <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}><span style={{ width: 96, flex: 'none' }}><Picture src={o.items[0].image} alt="" sizes="96px" /></span><p><Link href={`/order/${o.number}`}><b>{o.number}</b></Link><br /><span className="small-text">{day(o.at)}, {o.items.map((i) => i.name).join(', ')}</span></p></div>
            <span className="state">{o.statusName}</span><span className="num">{money(o.totals.total)}</span>
          </article>))}
        </div>
      ) : null}
      {tab === 'designs' && rows?.length ? (
        <div className="grid">{rows.map((x) => (
          <article className="card" key={x.code}><Link className="card-link" href={`/studio/${x.product.slug}?design=${x.code}`}><Picture src={x.image} alt={x.product.name} /><span className="card-row"><h2 className="card-name">{x.name}</h2><span className="card-price">{money(x.price)}</span></span><span className="card-note">{x.product.name}, {day(x.at)}</span></Link><button type="button" className="link small-text" onClick={() => run(() => api(`/account/designs/${x.code}`, { method: 'DELETE' })).then((ok) => ok && setData({ ...data, designs: rows.filter((r) => r !== x) }))}>Delete</button></article>))}
        </div>
      ) : null}
      {tab === 'wishlist' && rows?.length ? <div className="grid">{rows.map((p) => <ProductCard key={p.slug} product={p} heading="h2" />)}</div> : null}
      {tab === 'details' ? (
        <div className="advice">
          <form className="form" onSubmit={(e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)); run(() => api('/account/me', { method: 'PATCH', body: { name: f.name, phone: f.phone, news: f.news === 'on' } }), 'Saved.'); }}>
            <h2>Profile</h2>
            <Field label="Full name" name="name" defaultValue={me.name} error={errors.name} />
            <Field label="Mobile number" name="phone" type="tel" defaultValue={me.phone} error={errors.phone} />
            <label className="check"><input type="checkbox" name="news" defaultChecked={me.news} />News by email</label>
            <button className="btn line">Save</button>
          </form>
          <form className="form" onSubmit={(e) => { e.preventDefault(); const t = e.currentTarget; run(() => api('/account/password', { body: Object.fromEntries(new FormData(t)) }), 'Your password is changed.').then((ok) => ok && t.reset()); }}>
            <h2>Password</h2>
            <Field label="Current password" name="current" type="password" autoComplete="current-password" error={errors.current} />
            <Field label="New password" name="password" type="password" autoComplete="new-password" error={errors.password} hint="8 characters or more" />
            <button className="btn line">Change</button>
          </form>
          <section className="form" style={{ alignContent: 'start' }}>
            <h2>Addresses</h2>
            {me.addresses.map((a) => <div key={a._id} className="row"><p>{a.name ? `${a.name}, ` : ''}{a.line1}, {a.city} {a.pin}{a.main ? <span className="state" style={{ marginLeft: 8 }}>Main</span> : null}</p><button type="button" className="link small-text" onClick={() => run(() => api(`/account/addresses/${a._id}`, { method: 'DELETE' }), 'Removed.')}>Remove</button></div>)}
            {adding ? (
              <form className="form" onSubmit={(e) => { e.preventDefault(); run(() => api('/account/addresses', { body: adding }), 'Saved.').then((ok) => ok && setAdding(null)); }}>
                <AddressFields value={adding} onChange={setAdding} errors={errors} states={options.states} />
                <button className="btn line">Save the address</button>
              </form>
            ) : <button type="button" className="btn line" onClick={() => setAdding({})}>Add an address</button>}
          </section>
          <section className="form" style={{ alignContent: 'start' }}>
            <h2>Your data</h2>
            <p className="small-text"><a href="/api/account/export" download>Download everything we keep about you</a></p>
            <details>
              <summary>Delete my account</summary>
              <form className="form" style={{ marginTop: 16 }} onSubmit={(e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)); run(() => api('/account/delete', { body: f })).then((ok) => ok && bag.setMe(null)); }}>
                <p className="small-text">This removes your account, addresses, saved designs and wishlist for good. We keep your orders and invoices, because the tax law asks for it.</p>
                <Field label="Your password" name="password" type="password" autoComplete="current-password" error={errors.password} required />
                <button className="btn line">Delete my account</button>
              </form>
            </details>
          </section>
          {told ? <p role="status" className={`note ${Object.keys(errors).length ? 'bad' : ''}`}>{told}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
