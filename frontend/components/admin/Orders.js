'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Chip, Head, Pager, PAY, useAdmin, useLoad, Wait } from './ui';
import { api } from '@/lib/client';
import { day, money, plural } from '@/lib/format';

export default function Orders({ returns }) {
  const { lists, can, run, say } = useAdmin();
  const [f, setF] = useState(null);
  const [typed, setTyped] = useState('');
  const [picked, setPicked] = useState([]);
  useEffect(() => {
    const q = Object.fromEntries(new URLSearchParams(location.search));
    setTyped(q.q || '');
    setF(q);
  }, []);
  const query = f && new URLSearchParams({ ...f, ...(returns ? { returns: 1 } : {}) }).toString();
  const { data, error, again } = useLoad(f ? `/orders?${query}` : '');
  const set = (more) => {
    const next = Object.fromEntries(Object.entries({ ...f, page: '', ...more }).filter(([, v]) => v));
    setF(next);
    setPicked([]);
    history.replaceState(null, '', `?${new URLSearchParams(next)}`);
  };
  const names = Object.fromEntries([...lists.flow, ...lists.closed]);
  const total = Object.values(data?.counts || {}).reduce((a, b) => a + b, 0);
  const step = picked.length && data ? lists.flow.findIndex((s) => s[0] === data.rows.find((r) => r.number === picked[0])?.status) : -1;
  const next = step >= 0 && step < lists.flow.findIndex((s) => s[0] === 'ready') ? lists.flow[step + 1] : null;
  const same = data?.rows.filter((r) => picked.includes(r.number)).every((r) => r.status === lists.flow[step]?.[0]);
  return (
    <>
      <Head title={returns ? 'Returns' : 'Orders'}>
        {can('money') && !returns ? <a className="btn line" href={`/api/admin/orders/export.csv?${query || ''}`}>Export for Excel</a> : null}
      </Head>
      <form className="filters" onSubmit={(e) => { e.preventDefault(); set({ q: typed }); }}>
        <input type="search" aria-label="Search orders" placeholder={can('contact') ? 'Number, name, mobile, tracking' : 'Number, name, tracking'} value={typed} onChange={(e) => { setTyped(e.target.value); if (!e.target.value) set({ q: '' }); }} />
        <select aria-label="Payment" value={f?.payment || ''} onChange={(e) => set({ payment: e.target.value })}><option value="">Any payment</option>{Object.entries(PAY).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
        <select aria-label="Team" value={f?.team || ''} onChange={(e) => set({ team: e.target.value })}><option value="">Any team</option>{lists.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
        <label>From <input type="date" value={f?.from || ''} onChange={(e) => set({ from: e.target.value })} /></label>
        <label>to <input type="date" value={f?.to || ''} onChange={(e) => set({ to: e.target.value })} /></label>
      </form>
      {returns ? null : (
        <div className="stages" role="group" aria-label="Stage">
          <button type="button" aria-pressed={!f?.status} onClick={() => set({ status: '' })}>All<i>{total}</i></button>
          {[...lists.flow, ...lists.closed].map(([k, n]) => <button key={k} type="button" aria-pressed={f?.status === k} onClick={() => set({ status: k })}>{n}<i>{data?.counts[k] || 0}</i></button>)}
        </div>
      )}
      {picked.length ? (
        <div className="filters">
          <b>{picked.length} chosen</b>
          {next && same ? <button type="button" className="btn" onClick={async () => {
            const r = await run(() => api('/admin/orders/bulk/status', { body: { numbers: picked, to: next[0] } }));
            if (r) say(r.failed.length ? `${r.moved} moved. Not moved: ${r.failed.map((x) => `${x.number} (${x.why})`).join(', ')}` : `${plural(r.moved, 'order')} moved.`, !!r.failed.length);
            setPicked([]);
            again();
          }}>Move to: {next[1]}</button> : <span className="hint">Choose orders of the same stage to move them together.</span>}
        </div>
      ) : null}
      {!data ? <Wait error={error} /> : (
        <div className="panel flush">
          <div className="table-wrap">
            <table className="t">
              <thead><tr>{returns ? null : <th><span className="vh">Choose</span></th>}<th>Order</th><th>Date</th><th>Customer</th><th>What</th><th>Stage</th>{returns ? <th>Request</th> : <th>Payment</th>}<th>Promised for</th>{can('money') ? <th className="r">Total</th> : null}</tr></thead>
              <tbody>
                {data.rows.map((o) => (
                  <tr key={o.number}>
                    {returns ? null : <td><input type="checkbox" aria-label={`Choose ${o.number}`} checked={picked.includes(o.number)} onChange={(e) => setPicked(e.target.checked ? [...picked, o.number] : picked.filter((x) => x !== o.number))} /></td>}
                    <td><Link href={`/admin/orders/${o.number}`}>{o.number}</Link></td>
                    <td>{day(o.createdAt)}</td>
                    <td>{o.customer.name}<br /><span className="hint">{o.shipTo?.city}</span></td>
                    <td>{o.items.map((i) => `${i.name} ${i.sizeText?.split(' (')[0] || ''}${i.qty > 1 ? ` x${i.qty}` : ''}`).join(', ')}</td>
                    <td><Chip s={o.status}>{names[o.status]}</Chip>{o.late ? <><br /><span className="err">{plural(o.late, 'day')} late</span></> : null}</td>
                    {returns ? <td>{o.returns.map((r) => <span key={r._id}><Chip s={r.status}>{Object.fromEntries(lists.returns)[r.status]}</Chip> {r.reason}</span>)}</td> : <td><Chip s={o.payment.status}>{o.payment.method === 'cod' && o.payment.status === 'pending' ? 'On delivery' : PAY[o.payment.status]}</Chip></td>}
                    <td>{day(o.eta.to)}</td>
                    {can('money') ? <td className="r">{money(o.totals.total)}</td> : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data.rows.length ? null : <p style={{ padding: 24 }}>No orders match.</p>}
          <Pager data={data} onPage={(page) => set({ page })} />
        </div>
      )}
    </>
  );
}
