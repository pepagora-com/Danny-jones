'use client';
import { useMemo, useState } from 'react';
import Field from '../Field';
import Picture from '../Picture';
import { Head, useAdmin, useLoad, Wait } from './ui';
import { api } from '@/lib/client';

export default function Stock() {
  const { can, run } = useAdmin();
  const { data, error, again } = useLoad('/stock');
  const [id, setId] = useState('');
  const [edit, setEdit] = useState({});
  const p = data?.products.find((x) => x._id === id) || data?.products[0];
  const now = useMemo(() => Object.fromEntries((data?.rows || []).map((r) => [`${r.product}:${r.look}:${r.size}`, r])), [data]);
  if (!data) return <><Head title="Stock" /><Wait error={error} /></>;
  if (!p) return <><Head title="Stock" /><p className="note">Add a product first.</p></>;
  const sizes = p.sizes.length ? p.sizes : [''];
  const looks = p.kind === 'custom' ? p.looks.map((l, i) => [i, l.name, l.image]) : [[0, 'Pieces', p.images?.[0]?.url]];
  const low = data.rows.filter((r) => r.low && r.qty <= r.low).map((r) => ({ ...r, p: data.products.find((x) => x._id === r.product) })).filter((r) => r.p);
  const save = async () => {
    const rows = Object.entries(edit).map(([k, v]) => { const [look, size] = k.split('|'); const was = now[`${p._id}:${look}:${size}`]; return { look: +look, size, qty: Math.max(0, parseInt(v.qty ?? was?.qty ?? 0, 10) || 0), low: Math.max(0, parseInt(v.low ?? was?.low ?? 0, 10) || 0), was: was?.qty || 0 }; });
    await run(() => api('/admin/stock', { method: 'PUT', body: { product: p._id, rows } }), 'Stock saved.');
    setEdit({});
    again();
  };
  const cell = (look, size, field) => {
    const k = `${look}|${size}`;
    const row = now[`${p._id}:${look}:${size}`];
    const changed = edit[k]?.[field] !== undefined;
    return <input aria-label={`${field === 'low' ? 'Warn at' : 'Quantity'}, ${size || 'one size'}, ${look}`} type="number" min="0" className={changed ? 'changed' : ''} disabled={!can('stock')} value={edit[k]?.[field] ?? row?.[field] ?? (field === 'qty' ? 0 : 0)} onChange={(e) => setEdit({ ...edit, [k]: { ...edit[k], [field]: e.target.value } })} />;
  };
  return (
    <>
      <Head title="Stock">{can('stock') ? <button type="button" className="btn" disabled={!Object.keys(edit).length} onClick={save}>Save</button> : null}</Head>
      <div className="stack">
        {low.length ? <section className="panel"><h2>Running low</h2><p>{low.map((r) => `${r.p.name}${r.p.kind === 'custom' ? `, ${r.p.looks[r.look]?.name}` : ''} ${r.size}: ${r.qty} left`).join('; ')}</p></section> : null}
        <section className="panel">
          <Field label="Product" as="select" value={p._id} onChange={(e) => { setId(e.target.value); setEdit({}); }}>{data.products.map((x) => <option key={x._id} value={x._id}>{x.name}, {x.sku}</option>)}</Field>
          <p className="hint">{p.kind === 'custom' ? 'Finished pairs on the shelf in regular width. They leave sooner. Without a pair on the shelf the shoe is made to order, so customers can always buy it.' : 'This product can only be bought while there are pieces here.'}</p>
          <div className="table-wrap"><table className="t stock-grid">
            <thead><tr><th><span className="vh">Picture</span></th><th>{p.kind === 'custom' ? 'Look' : ''}</th>{sizes.map((s) => <th key={s}>{s || 'Quantity'}</th>)}</tr></thead>
            <tbody>{looks.map(([i, n, image]) => <tr key={i}><td><Picture src={image} alt="" sizes="96px" /></td><td>{n}</td>{sizes.map((s) => <td key={s}>{cell(i, String(s), 'qty')}</td>)}</tr>)}</tbody>
            {p.kind === 'standard' ? <tbody><tr><td /><td>Warn me at</td>{sizes.map((s) => <td key={s}>{cell(0, String(s), 'low')}</td>)}</tr></tbody> : null}
          </table></div>
        </section>
      </div>
    </>
  );
}
