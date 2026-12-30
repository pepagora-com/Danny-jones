'use client';
import { useEffect, useState } from 'react';
import Field from '../Field';
import { Head, useAdmin, useLoad, Wait } from './ui';
import { api } from '@/lib/client';

const uid = () => Math.random().toString(36).slice(2, 8);
export default function Settings() {
  const { run, lists } = useAdmin();
  const { data, error } = useLoad('/settings');
  const [s, setS] = useState(null);
  useEffect(() => { if (data) setS(data.settings); }, [data]);
  if (!s) return <><Head title="Settings" /><Wait error={error} /></>;
  const put = (key, more) => setS((x) => ({ ...x, [key]: Array.isArray(more) ? more : { ...x[key], ...more } }));
  const save = (key) => run(() => api(`/admin/settings/${key}`, { method: 'PUT', body: { value: s[key] } }), 'Saved.');
  const t = (key, f, label, more = {}) => <Field label={label} value={s[key]?.[f] ?? ''} onChange={(e) => put(key, { [f]: more.type === 'number' ? (e.target.value === '' ? null : Number(e.target.value)) : e.target.value })} {...more} />;
  const Box = ({ k, title, hint, children }) => <section className="panel"><div><h2>{title}</h2>{hint ? <p className="hint">{hint}</p> : null}</div>{children}<button type="button" className="btn line" style={{ justifySelf: 'start' }} onClick={() => save(k)}>Save</button></section>;
  const pair = (label, a, set) => <div><p className="label">{label}</p><div className="two-col">{[0, 1].map((i) => <Field key={i} label={i ? 'to days' : 'from days'} type="number" min="0" value={a[i]} onChange={(e) => set(a.map((v, n) => (n === i ? Number(e.target.value) : v)))} />)}</div></div>;
  return (
    <>
      <Head title="Settings" />
      <div className="two-col">
        {Box({ k: 'seller', title: 'Shop', hint: 'Shown in the footer, on invoices and to search engines.', children: <>{t('seller', 'name', 'Name')}{t('seller', 'address', 'Full address', { as: 'textarea' })}<div className="two-col">{t('seller', 'street', 'Street only')}{t('seller', 'city', 'City')}{t('seller', 'pin', 'PIN code')}<Field label="State" as="select" value={s.seller.state} onChange={(e) => put('seller', { state: e.target.value })} hint="Decides between CGST, SGST and IGST">{lists.states.map((x) => <option key={x}>{x}</option>)}</Field></div>{t('seller', 'gstin', 'GSTIN')}<div className="two-col">{t('seller', 'email', 'Email')}{t('seller', 'phone', 'Phone')}{t('seller', 'whatsapp', 'WhatsApp, digits only')}{t('seller', 'insta', 'Instagram address')}{t('seller', 'facebook', 'Facebook address')}</div></> })}
        <div className="stack">
          {Box({ k: 'tax', title: 'GST', hint: 'Ask your accountant which rates apply. A product can have its own rate.', children: <><Field label="Prices in the shop" as="select" value={s.tax.mode} onChange={(e) => put('tax', { mode: e.target.value })}><option value="inclusive">Include GST</option><option value="exclusive">GST is added</option></Field><div className="two-col">{t('tax', 'limit', 'Price limit for a pair', { type: 'number' })}{t('tax', 'low', 'GST % up to the limit', { type: 'number' })}{t('tax', 'high', 'GST % above the limit', { type: 'number' })}{t('tax', 'belt', 'GST % for belts', { type: 'number', placeholder: String(s.tax.high) })}{t('tax', 'hsn', 'HSN code for footwear')}</div></> })}
          {Box({ k: 'payments', title: 'Payments', hint: 'Online payment appears by itself when the Razorpay keys are set on the server.', children: <><label className="check"><input type="checkbox" checked={!!s.payments?.cod} onChange={(e) => put('payments', { cod: e.target.checked })} />Offer cash on delivery</label>{t('payments', 'codMax', 'Up to an order of, in rupees', { type: 'number' })}<Field label="Refunds of one order above this sum need a second person" type="number" min="0" value={s.payments?.refundLimit ?? 20000} onChange={(e) => put('payments', { refundLimit: Number(e.target.value) })} hint="In rupees. 0 means every refund" /></> })}
          {Box({ k: 'promo', title: 'Line at the top', children: <><label className="check"><input type="checkbox" checked={!!s.promo.on} onChange={(e) => put('promo', { on: e.target.checked })} />Show it</label>{t('promo', 'text', 'Text')}</> })}
        </div>
        {Box({ k: 'shipping', title: 'Delivery', children: <>{s.shipping.map((m, i) => { const set = (more) => put('shipping', s.shipping.map((x, n) => (n === i ? { ...x, ...more } : x))); return <div key={m.id} className="stack" style={{ borderTop: i ? '1px solid var(--line)' : 0, paddingTop: i ? 14 : 0 }}><div className="two-col"><Field label="Name" value={m.name} onChange={(e) => set({ name: e.target.value })} /><Field label="Price in rupees" type="number" min="0" value={m.fee} onChange={(e) => set({ fee: Number(e.target.value) })} /><Field label="Free from an order of" type="number" min="0" value={m.freeOver ?? ''} onChange={(e) => set({ freeOver: e.target.value === '' ? null : Number(e.target.value) })} /></div>{pair('Time with the courier', m.days, (days) => set({ days }))}<label className="check"><input type="checkbox" checked={m.on} onChange={(e) => set({ on: e.target.checked })} />Offer it</label></div>; })}<button type="button" className="link" style={{ justifySelf: 'start' }} onClick={() => put('shipping', [...s.shipping, { id: uid(), name: 'New', fee: 0, days: [3, 5], on: false }])}>Add another</button></> })}
        <div className="stack">
          {Box({ k: 'lead', title: 'Making time', hint: 'Added to the time with the courier for the dates customers see.', children: <>{pair('Made to order', s.lead.custom, (custom) => put('lead', { custom }))}{pair('From the shelf', s.lead.ready, (ready) => put('lead', { ready }))}</> })}
          {Box({ k: 'stageDays', title: 'Longest time at each stage, in days', hint: 'After that an order is shown as late.', children: <div className="three-col">{lists.flow.filter((f) => f[0] !== 'delivered').map(([k, n]) => <Field key={k} label={n} type="number" min="0" value={s.stageDays?.[k] ?? ''} onChange={(e) => put('stageDays', { [k]: Number(e.target.value) })} />)}</div> })}
          {Box({ k: 'returns', title: 'Returns', hint: 'Also told to Google. Keep the page Delivery and returns the same.', children: <><label className="check"><input type="checkbox" checked={s.returns.on} onChange={(e) => put('returns', { on: e.target.checked })} />Customers can ask for a return</label>{t('returns', 'days', 'Days after delivery', { type: 'number' })}{t('returns', 'text', 'Text for the customer', { as: 'textarea' })}</> })}
        </div>
        {Box({ k: 'couriers', title: 'Couriers', children: <>{s.couriers.map((c, i) => { const set = (more) => put('couriers', s.couriers.map((x, n) => (n === i ? { ...x, ...more } : x))); return <div key={c.id} className="two-col"><Field label="Name" value={c.name} onChange={(e) => set({ name: e.target.value })} /><Field label="Tracking page" value={c.url} onChange={(e) => set({ url: e.target.value })} /><label className="check full"><input type="checkbox" checked={c.on} onChange={(e) => set({ on: e.target.checked })} />In use</label></div>; })}<button type="button" className="link" style={{ justifySelf: 'start' }} onClick={() => put('couriers', [...s.couriers, { id: uid(), name: 'New courier', url: '', on: true }])}>Add a courier</button></> })}
        <div className="stack">
          {Box({ k: 'teams', title: 'Workshop teams', children: <>{s.teams.map((c, i) => <div key={c.id} className="two-col">{[['name', 'Team'], ['lead', 'Led by']].map(([k, n]) => <Field key={k} label={n} value={c[k]} onChange={(e) => put('teams', s.teams.map((x, m) => (m === i ? { ...x, [k]: e.target.value } : x)))} />)}</div>)}<button type="button" className="link" style={{ justifySelf: 'start' }} onClick={() => put('teams', [...s.teams, { id: uid(), name: 'New team', lead: '' }])}>Add a team</button></> })}
          {Box({ k: 'invoice', title: 'Numbers', hint: 'Orders look like DJ-1001, invoices like DJ/26-27/0001. Invoice numbers start again each April.', children: <div className="two-col">{t('invoice', 'prefix', 'Letters at the start')}{t('invoice', 'start', 'First invoice number', { type: 'number' })}</div> })}
          {Box({ k: 'seo', title: 'Google', children: <>{t('seo', 'googleVerification', 'Search Console code', { hint: 'Only the content value of the meta tag' })}{t('seo', 'gtmId', 'Tag Manager', { placeholder: 'GTM-' })}{t('seo', 'gaId', 'Analytics, if you do not use Tag Manager', { placeholder: 'G-' })}<p className="hint">Sitemap: /sitemap.xml. Product feed for Merchant Center: /feeds/google.xml</p></> })}
        </div>
      </div>
    </>
  );
}
