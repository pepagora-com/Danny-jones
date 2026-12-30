'use client';
import { useEffect, useState } from 'react';
import Dialog from '../Dialog';
import Field from '../Field';
import SeoFields from './SeoFields';
import { Chip, Head, PictureInput, toNumber, useAdmin, useLoad, Wait } from './ui';
import { api } from '@/lib/client';
import { day, money } from '@/lib/format';

const date = (v) => (v ? String(v).slice(0, 10) : '');
const KINDS = {
  coupons: {
    title: 'Coupons', one: 'coupon', path: '/coupons', fresh: { code: '', type: 'percent', value: 10, min: 0, active: true },
    cols: [['Code', (r) => r.code], ['Worth', (r) => (r.type === 'percent' ? `${r.value}%${r.maxOff ? `, up to ${money(r.maxOff)}` : ''}` : money(r.value))], ['From', (r) => money(r.min)], ['Used', (r) => `${r.used}${r.limit ? ` of ${r.limit}` : ''}`], ['Until', (r) => (r.ends ? day(r.ends) : 'No end')]],
    fields: [['code', 'Code', {}], ['type', 'Kind', { options: [['percent', 'Percent of the order'], ['amount', 'Fixed amount']] }], ['value', 'Worth', { type: 'number' }], ['min', 'Smallest order in rupees', { type: 'number' }], ['maxOff', 'At most, in rupees', { type: 'number' }], ['limit', 'How many times in total', { type: 'number' }], ['starts', 'First day', { type: 'date' }], ['ends', 'Ends on', { type: 'date' }]],
  },
  categories: {
    title: 'Categories', one: 'category', path: '/categories', fresh: { name: '', slug: '', order: 100, active: true, seo: {} }, seo: true,
    cols: [['Name', (r) => r.name], ['Address', (r) => `/${r.slug}`], ['Place', (r) => r.order]],
    fields: [['name', 'Name', {}], ['singular', 'Name for one', {}], ['slug', 'Address', { hint: 'Changing it breaks old links' }], ['order', 'Place in menus', { type: 'number' }]],
  },
  pages: {
    title: 'Pages', one: 'page', path: '/pages', fresh: { title: '', slug: '', body: '', footer: true, active: true, seo: {} }, seo: true,
    cols: [['Page', (r) => r.title || { home: 'Home page', shop: 'All shoes', ready: 'Ready made looks', design: 'Design your own' }[r.key]], ['Address', (r) => `/${r.slug}`], ['Footer', (r) => (r.footer ? 'Yes' : '')]],
    fields: (r) => (r.key ? [] : [['title', 'Title', {}], ['slug', 'Address', {}], ['body', 'Text', { as: 'textarea', rows: 16, className: 'full', hint: '## makes a heading, a line that begins with - a list, [text](/address) a link' }]]),
    checks: [['footer', 'Link in the footer']], keep: (r) => r.key,
  },
  templates: {
    title: 'Email texts', one: 'text', path: '/templates', noAdd: true,
    cols: [['When', (r) => r.name], ['Subject', (r) => r.subject]],
    fields: [['subject', 'Subject', { className: 'full' }], ['body', 'Message', { as: 'textarea', rows: 9, className: 'full', hint: 'Filled in by the shop: {name} {order} {shoes} {total} {courier} {tracking} {why} {amount} {link}' }]],
  },
  featured: {
    title: 'Featured designs', one: 'design', path: '/featured', noAdd: true,
    cols: [['Name', (r) => r.name], ['Shoe', (r) => r.model], ['Shown under', (r) => (r.tags || []).map((t) => ({ trending: 'Trending', featured: 'Featured' })[t] || t).join(', ')]],
    fields: [['name', 'Name', {}], ['order', 'Place', { type: 'number' }]], picture: true, tags: [['trending', 'Trending custom designs'], ['featured', 'Featured designs']],
  },
};

export default function Collection({ kind }) {
  const k = KINDS[kind];
  const { run } = useAdmin();
  const { data, error, again } = useLoad(k.path);
  const [row, setRow] = useState(null);
  useEffect(() => { setRow(null); }, [kind]);
  const fields = row ? (typeof k.fields === 'function' ? k.fields(row) : k.fields) : [];
  const save = async (e) => {
    e.preventDefault();
    const body = { ...row };
    for (const [key, , o] of fields) if (o.type === 'number') body[key] = toNumber(body[key]) ?? (['min', 'value'].includes(key) ? 0 : null);
    if (body.seo?.qa) body.seo = { ...body.seo, qa: body.seo.qa.filter((x) => x.q.trim() && x.a.trim()) };
    const r = await run(() => api(`/admin${k.path}${row._id ? `/${row._id}` : ''}`, { method: row._id ? 'PUT' : 'POST', body }), 'Saved.');
    if (r) { setRow(null); again(); }
  };
  return (
    <>
      <Head title={k.title}>{k.noAdd ? null : <button type="button" className="btn" onClick={() => setRow({ ...k.fresh })}>Add a {k.one}</button>}</Head>
      {!data ? <Wait error={error} /> : (
        <div className="panel flush"><div className="table-wrap"><table className="t">
          <thead><tr>{k.cols.map(([n]) => <th key={n}>{n}</th>)}<th>State</th><th><span className="vh">Change</span></th></tr></thead>
          <tbody>{data.rows.map((r) => <tr key={r._id}>{k.cols.map(([n, f], i) => <td key={n}>{i ? f(r) : <b>{f(r)}</b>}</td>)}<td>{r.active === false ? <Chip>Off</Chip> : <Chip s="shown">On</Chip>}</td><td className="r"><button type="button" className="link" onClick={() => setRow(structuredClone(r))}>Change</button></td></tr>)}</tbody>
        </table></div>{data.rows.length ? null : <p style={{ padding: 24 }}>Nothing here yet.</p>}</div>
      )}
      <Dialog title={row?._id ? `Change ${k.one}` : `Add a ${k.one}`} open={!!row} onClose={() => setRow(null)}>
        {row ? (
          <form className="stack" onSubmit={save}>
            {fields.length ? <div className="two-col">{fields.map(([key, label, { options, ...o }]) => <Field key={key} label={label} {...(options ? { as: 'select' } : {})} {...o} value={o.type === 'date' ? date(row[key]) : row[key] ?? ''} onChange={(e) => setRow({ ...row, [key]: e.target.value })}>{options?.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</Field>)}</div> : null}
            {k.picture ? <div className="row">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={row.image} alt="" width="120" height="90" /><PictureInput label="New picture" onDone={(url) => setRow((r) => ({ ...r, image: url }))} /></div> : null}
            {k.tags?.map(([t, n]) => <label key={t} className="check"><input type="checkbox" checked={!!row.tags?.includes(t)} onChange={(e) => setRow({ ...row, tags: e.target.checked ? [...(row.tags || []), t] : row.tags.filter((x) => x !== t) })} />{n}</label>)}
            {(k.checks || []).map(([key, n]) => <label key={key} className="check"><input type="checkbox" checked={!!row[key]} onChange={(e) => setRow({ ...row, [key]: e.target.checked })} />{n}</label>)}
            {k.keep?.(row) ? null : <label className="check"><input type="checkbox" checked={row.active !== false} onChange={(e) => setRow({ ...row, active: e.target.checked })} />Switched on</label>}
            {k.seo ? <SeoFields value={row.seo || {}} onChange={(seo) => setRow({ ...row, seo })} address={`/${row.slug || ''}`} /> : null}
            <div className="row">
              <button className="btn">Save</button>
              {row._id && !k.noAdd && !k.keep?.(row) ? <button type="button" className="link err" onClick={async (e) => { const b = e.currentTarget; if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Press again to delete'; return; } if (await run(() => api(`/admin${k.path}/${row._id}`, { method: 'DELETE' }), 'Deleted.')) { setRow(null); again(); } }}>Delete</button> : null}
            </div>
          </form>
        ) : null}
      </Dialog>
    </>
  );
}
