'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Chip, Head, Pager, useLoad, Wait } from './ui';
import { time } from '@/lib/format';
export default function Log({ kind }) {
  const [page, setPage] = useState(1);
  const { data, error } = useLoad(`/${kind}?page=${page}`);
  const history = kind === 'history';
  return (
    <>
      <Head title={history ? 'History' : 'Messages'} />
      {!data ? <Wait error={error} /> : (
        <div className="panel flush"><div className="table-wrap"><table className="t">
          <thead><tr><th>When</th>{history ? <><th>Who</th><th>What</th><th>On</th><th>Details</th></> : <><th>Order</th><th>To</th><th>Subject</th><th>State</th></>}</tr></thead>
          <tbody>{data.rows.map((r) => <tr key={r._id}><td style={{ whiteSpace: 'nowrap' }}>{time(r.createdAt)}</td>{history ? <><td>{r.by}</td><td>{r.action}</td><td>{/^[A-Z]+-\d+$/.test(r.target) ? <Link href={`/admin/orders/${r.target}`}>{r.target}</Link> : r.target}</td><td className="small-text">{r.detail ? JSON.stringify(r.detail).slice(0, 160).replace(/[{}"]/g, '').replace(/,/g, ', ').replace(/:/g, ': ') : ''}</td></> : <><td><Link href={`/admin/orders/${r.number}`}>{r.number}</Link></td><td>{r.to}</td><td><details><summary>{r.subject}</summary>{r.body}</details></td><td><Chip s={r.status}>{{ sent: 'Sent', logged: 'Not sent, no email set up', failed: 'Failed' }[r.status]}</Chip></td></>}</tr>)}</tbody>
        </table></div>{data.rows.length ? null : <p style={{ padding: 24 }}>Nothing yet.</p>}<Pager data={data} onPage={setPage} /></div>
      )}
    </>
  );
}
