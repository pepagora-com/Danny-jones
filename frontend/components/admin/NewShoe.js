'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import Field from '../Field';
import ModelEditor from './ModelEditor';
import { Head, useAdmin, useLoad, Wait } from './ui';
import { api } from '@/lib/client';

export default function NewShoe() {
  const { can, run } = useAdmin();
  const router = useRouter();
  const cats = useLoad(can('shoes') ? '/categories' : '');
  const [m, setM] = useState({ url: '', turn: [0, 0, 0], map: [], cols: {}, fam: 'dress' });
  const [form, setForm] = useState({ name: '', sku: '', price: '', line: '', type: '' });
  const [busy, setBusy] = useState(false);
  const picture = useRef(null);
  if (!can('shoes')) return <Wait error="You do not have the right to add products." />;
  if (!cats.data) return <><Head title="Add a shoe from a 3D file" /><Wait error={cats.error} /></>;
  const f = (key, label, more) => <Field label={label} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} {...more} />;
  const save = async (e) => {
    e.preventDefault();
    const active = e.nativeEvent.submitter?.value === 'show';
    setBusy(true);
    const r = await run(async () => {
      const image = await picture.current();
      return api('/admin/products', { body: { ...form, short: form.name, nick: form.name, price: Number(form.price), type: form.type || cats.data.rows[0].key, fresh: true, active, model3d: { ...m, image } } });
    }, active ? 'Saved. The shoe is in the shop.' : 'Saved. It stays hidden until you show it.');
    if (r) router.push(`/admin/products/${r.id}`);
    else setBusy(false);
  };
  const ready = m.url && m.map.some((x) => x[1]);
  return (
    <form onSubmit={save}>
      <Head title="Add a shoe from a 3D file"><Link className="btn line" href="/admin/products">Back to products</Link></Head>
      <div className="split">
        <section className="panel"><h2>3D file</h2><ModelEditor value={m} onChange={setM} picture={picture} /></section>
        <aside className="stack">
          <section className="panel">
            <h2>Product</h2>
            {f('name', 'Name', { required: true, maxLength: 150 })}
            {f('sku', 'Model number', { required: true, maxLength: 40 })}
            {f('price', 'Starting price in rupees', { type: 'number', min: 0, required: true })}
            {f('line', 'One line on cards', { maxLength: 200 })}
            <Field label="Category" as="select" value={form.type || cats.data.rows[0]?.key} onChange={(e) => { setForm({ ...form, type: e.target.value }); setM({ ...m, fam: ['dress', 'boots'].includes(e.target.value) ? 'dress' : 'sneaker' }); }} hint="The sizes are taken from another shoe in this category. You can change them later.">{cats.data.rows.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}</Field>
            <button className="btn" value="show" disabled={busy || !ready}>Save and show in the shop</button>
            <button className="btn line" value="hide" disabled={busy || !ready}>Save, keep it hidden</button>
            {ready ? null : <p className="hint">Choose a 3D file and match at least one piece first.</p>}
          </section>
        </aside>
      </div>
    </form>
  );
}
