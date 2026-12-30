'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import Field from '../Field';
import { Chip, Head, useAdmin, useLoad, Wait } from './ui';
import { api } from '@/lib/client';
import { day, money } from '@/lib/format';
export default function Customer({ email }) {
  const { lists, run, can, say } = useAdmin();
  const { data, error, again } = useLoad(`/customers/${encodeURIComponent(email)}`);
  const router = useRouter();
  const [sure, setSure] = useState(false);
  const [note, setNote] = useState('');
  useEffect(() => { setNote(data?.account?.note || ''); }, [data]);
  if (!data) return <Wait error={error} />;
  const names = Object.fromEntries([...lists.flow, ...lists.closed]);
  const patch = (body, ok) => run(() => api(`/admin/customers/${encodeURIComponent(email)}`, { method: 'PATCH', body }), ok).then(again);
  return (
    <>
      <Head title={data.account?.name || email} />
      <div className="split">
        <section className="panel flush"><div className="table-wrap"><table className="t"><thead><tr><th>Order</th><th>Date</th><th>What</th><th>Stage</th><th className="r">Total</th></tr></thead><tbody>{data.orders.map((o) => <tr key={o.number}><td><Link href={`/admin/orders/${o.number}`}>{o.number}</Link></td><td>{day(o.createdAt)}</td><td>{o.items.map((i) => i.name).join(', ')}</td><td><Chip s={o.status}>{names[o.status]}</Chip></td><td className="r">{o.totals ? money(o.totals.total) : ''}</td></tr>)}</tbody></table></div></section>
        <aside className="panel">
          <h2>{data.account ? `Account since ${day(data.account.joined)}` : 'Orders as a guest'}</h2>
          <p>{email}<br />{data.account?.phone}</p>
          {data.account?.addresses.map((a) => <p key={a._id} className="small-text">{a.line1}, {a.city} {a.pin}, {a.state}</p>)}
          {data.account ? (
            <>
              <Field label="Note for the shop" as="textarea" value={note} onChange={(e) => setNote(e.target.value)} />
              <button type="button" className="btn line" onClick={() => patch({ note }, 'Note saved.')}>Save the note</button>
              <button type="button" className="link err" style={{ justifySelf: 'start' }} onClick={() => patch({ blocked: !data.account.blocked }, data.account.blocked ? 'The account is open again.' : 'The account is blocked.')}>{data.account.blocked ? 'Open the account again' : 'Block this account'}</button>
            </>
          ) : null}
          {can('admin') ? (
            <details>
              <summary>Requests about personal data</summary>
              <div className="stack" style={{ marginTop: 12 }}>
                <a className="btn line" href={`/api/admin/customers/${encodeURIComponent(email)}/export`} download>Download a copy of the data</a>
                <label className="check"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} />The customer has asked in writing. This cannot be undone.</label>
                <button type="button" className="btn red" disabled={!sure} onClick={async () => { const r = await run(() => api(`/admin/customers/${encodeURIComponent(email)}/erase`, { method: 'POST' })); if (r) { say(r.ordersKept ? `Erased. ${r.ordersKept} orders stay for the tax office.` : 'Erased.'); router.push('/admin/customers'); } }}>Erase this customer</button>
              </div>
            </details>
          ) : null}
        </aside>
      </div>
    </>
  );
}
