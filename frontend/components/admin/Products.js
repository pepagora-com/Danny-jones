'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import Dialog from '../Dialog';
import Field from '../Field';
import Picture from '../Picture';
import { Chip, Head, useAdmin, useLoad, Wait } from './ui';
import { api } from '@/lib/client';
import { money } from '@/lib/format';

export default function Products() {
  const { can, run } = useAdmin();
  const router = useRouter();
  const { data, error } = useLoad('/products');
  const cats = useLoad(can('shoes') ? '/categories' : '');
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [form, setForm] = useState(null);
  if (!data) return <><Head title="Products" /><Wait error={error} /></>;
  const names = Object.fromEntries((cats.data?.rows || []).map((c) => [c.key, c.name]));
  const rows = data.rows.filter((p) => (!type || p.type === type) && `${p.name} ${p.sku}`.toLowerCase().includes(q.toLowerCase()));
  const customs = data.rows.filter((p) => p.kind === 'custom');
  return (
    <>
      <Head title="Products">{can('shoes') ? <><Link className="btn line" href="/admin/products/new-3d">Add a shoe from a 3D file</Link><button type="button" className="btn" onClick={() => setForm({ kind: 'custom', copyOf: customs[0]?._id, name: '', sku: '', price: '', type: customs[0]?.type || '' })}>Add a product</button></> : null}</Head>
      <div className="filters">
        <input type="search" aria-label="Search products" placeholder="Name or number" value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Category" value={type} onChange={(e) => setType(e.target.value)}><option value="">All categories</option>{[...new Set(data.rows.map((p) => p.type))].map((t) => <option key={t} value={t}>{names[t] || t}</option>)}</select>
        <span className="hint">{rows.length} products</span>
      </div>
      <div className="panel flush"><div className="table-wrap"><table className="t">
        <thead><tr><th><span className="vh">Picture</span></th><th>Name</th><th>Number</th><th>Category</th><th>Kind</th><th>State</th><th className="r">Price from</th></tr></thead>
        <tbody>{rows.map((p) => <tr key={p._id}><td><Picture src={p.image} alt="" sizes="96px" /></td><td>{can('shoes stock') ? <Link href={`/admin/products/${p._id}`}>{p.name}</Link> : p.name}<br /><span className="hint">/{p.slug}</span></td><td>{p.sku}</td><td>{names[p.type] || p.type}</td><td>{p.kind === 'custom' ? `3D, ${p.looks} looks` : 'Standard'}</td><td>{p.active ? <Chip s="shown">In the shop</Chip> : <Chip>Hidden</Chip>} {p.bestSeller ? <Chip>Best seller</Chip> : null} {p.fresh ? <Chip>New</Chip> : null}</td><td className="r">{money(p.price)}</td></tr>)}</tbody>
      </table></div></div>
      <Dialog title="Add a product" open={!!form} onClose={() => setForm(null)}>
        {form ? (
          <form className="stack" onSubmit={async (e) => {
            e.preventDefault();
            const from = form.kind === 'custom' ? (await run(() => api(`/admin/products/${form.copyOf}`)))?.product : null;
            if (form.kind === 'custom' && !from) return;
            const body = from
              ? { ...from, copyOf: from._id, name: form.name, short: form.name, nick: form.name, sku: form.sku, slug: '', price: Number(form.price), active: false, bestSeller: false, fresh: true, looks: undefined, seo: { ...from.seo, title: '', description: '', h1: form.name, noindex: false } }
              : { name: form.name, sku: form.sku, price: Number(form.price), type: form.type, active: false, fresh: true };
            const r = await run(() => api('/admin/products', { body }), 'Added. It stays hidden until you show it.');
            if (r) router.push(`/admin/products/${r.id}`);
          }}>
            <Field label="Kind" as="select" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}><option value="custom">Shoe or belt for the 3D designer</option><option value="standard">Ordinary product, such as shoe cream</option></Field>
            {form.kind === 'custom' ? <Field label="Start from" as="select" value={form.copyOf} onChange={(e) => setForm({ ...form, copyOf: e.target.value })} hint="The new product uses the same 3D model and looks, with its own name, price, texts and pictures.">{customs.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}</Field> : <Field label="Category" as="select" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>{(cats.data?.rows || []).map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}</Field>}
            <Field label="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            <div className="two-col"><Field label="Product number" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} required /><Field label="Price in rupees" type="number" min="0" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} required /></div>
            <button className="btn">Add and open</button>
          </form>
        ) : null}
      </Dialog>
    </>
  );
}
