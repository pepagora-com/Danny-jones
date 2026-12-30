'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Chip, Head, Pager, useAdmin, useLoad, Wait } from './ui';
import { day, money } from '@/lib/format';
export default function Customers() {
  const { can } = useAdmin();
  const [q, setQ] = useState('');
  const [typed, setTyped] = useState('');
  const [page, setPage] = useState(1);
  const { data, error } = useLoad(`/customers?q=${encodeURIComponent(q)}&page=${page}`);
  return (
    <>
      <Head title="Customers">{can('contact') ? <a className="btn line" href="/api/admin/subscribers.csv">Email sign ups</a> : null}</Head>
      <form className="filters" onSubmit={(e) => { e.preventDefault(); setPage(1); setQ(typed); }}><input type="search" aria-label="Search customers" placeholder="Name, email or mobile" value={typed} onChange={(e) => setTyped(e.target.value)} /><button className="btn line">Search</button></form>
      {!data ? <Wait error={error} /> : (
        <div className="panel flush"><div className="table-wrap"><table className="t">
          <thead><tr><th>Name</th>{can('contact') ? <><th>Email</th><th>Mobile</th></> : null}<th>City</th><th className="r">Orders</th>{can('money') ? <th className="r">Spent</th> : null}<th>Last order</th><th>Account</th></tr></thead>
          <tbody>{data.rows.map((c, i) => <tr key={c.email || i}><td>{c.email ? <Link href={`/admin/customers/${encodeURIComponent(c.email)}`}>{c.name}</Link> : c.name}</td>{can('contact') ? <><td>{c.email}</td><td>{c.phone}</td></> : null}<td>{c.city}</td><td className="r">{c.orders}</td>{can('money') ? <td className="r">{money(c.spent)}</td> : null}<td>{c.last ? day(c.last) : ''}</td><td>{c.blocked ? <Chip s="cancelled">Blocked</Chip> : c.account ? 'Yes' : 'Guest'}</td></tr>)}</tbody>
        </table></div>{data.rows.length ? null : <p style={{ padding: 24 }}>Nobody matches.</p>}<Pager data={data} onPage={setPage} /></div>
      )}
    </>
  );
}
