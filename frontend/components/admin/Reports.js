'use client';
import { useState } from 'react';
import { Head, useAdmin, useLoad, Wait } from './ui';
import { money } from '@/lib/format';
const iso = (d) => d.toLocaleDateString('en-CA');
export default function Reports() {
  const { can } = useAdmin();
  const [f, setF] = useState({ from: iso(new Date(Date.now() - 29 * 864e5)), to: iso(new Date()) });
  const { data, error } = useLoad(`/reports/sales?from=${f.from}&to=${f.to}`);
  const month = (back) => { const d = new Date(); setF({ from: iso(new Date(d.getFullYear(), d.getMonth() - back, 1)), to: iso(new Date(d.getFullYear(), d.getMonth() - back + 1, 0)) }); };
  const Table = ({ title, head, rows }) => <section className="panel flush"><div style={{ padding: '16px 20px' }}><h2>{title}</h2></div><div className="table-wrap"><table className="t"><thead><tr>{head.map((h, i) => <th key={h} className={i ? 'r' : ''}>{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, k) => <td key={k} className={k ? 'r' : ''}>{c}</td>)}</tr>)}</tbody></table></div>{rows.length ? null : <p style={{ padding: 20 }}>No paid orders in this time.</p>}</section>;
  return (
    <>
      <Head title="Reports">{can('money') ? <a className="btn line" href={`/api/admin/orders/export.csv?from=${f.from}&to=${f.to}`}>Export for Excel</a> : null}</Head>
      <div className="filters">
        <label>From <input type="date" value={f.from} onChange={(e) => e.target.value && setF({ ...f, from: e.target.value })} /></label><label>to <input type="date" value={f.to} onChange={(e) => e.target.value && setF({ ...f, to: e.target.value })} /></label>
        <button type="button" className="btn line" onClick={() => month(0)}>This month</button><button type="button" className="btn line" onClick={() => month(1)}>Last month</button>
      </div>
      {!data ? <Wait error={error} /> : (
        <div className="stack">
          <div className="tiles">{[['Paid orders', data.sum.orders], ['Sales', money(data.sum.total)], ['GST in sales', money(data.sum.tax)], ['Discounts', money(data.sum.discount)], ['Paid back', money(data.sum.refunded)], ['Average order', money(data.sum.orders ? data.sum.total / data.sum.orders : 0)]].map(([n, v]) => <div key={n} className="tile-n"><strong>{v}</strong><span>{n}</span></div>)}</div>
          <Table title="Products" head={['Product', 'Pieces', 'Own designs', 'Sales']} rows={data.products.map((p) => [p._id, p.qty, p.custom, money(p.total)])} />
          <div className="two-col">
            <Table title="GST by rate, items only" head={['HSN', 'Rate', 'Pieces', 'Taxable value', 'GST']} rows={data.gst.map((g) => [g.hsn, `${g.rate}%`, g.qty, money(g.taxable), money(g.tax)])} />
            <Table title="States" head={['State', 'Orders', 'Sales']} rows={data.states.map((s) => [s._id, s.orders, money(s.total)])} />
            <Table title="Shoe sizes" head={['UK size', 'Pairs']} rows={data.sizes.map((s) => [s._id, s.qty])} />
          </div>
        </div>
      )}
    </>
  );
}
