'use client';
import Link from 'next/link';
import { Chip, Head, useAdmin, useLoad, Wait } from './ui';
import { day, money, plural } from '@/lib/format';

export default function Home() {
  const { me, can, lists } = useAdmin();
  const { data, error } = useLoad('/reports/home');
  const health = useLoad(can('admin') ? '/health' : '');
  if (!data) return <Wait error={error} />;
  const orders = !!data.counts;
  const n = (s) => data.counts?.[s] || 0;
  const making = ['approved', 'queued', 'making', 'quality', 'packing'].reduce((t, s) => t + n(s), 0);
  const top = Math.max(1, ...(data.days || []).map((d) => d.total));
  const open = health.data?.checks.filter((c) => !c.ok) || [];
  // A bar for every day, also the quiet ones
  const days = Array.from({ length: 30 }, (_, i) => {
    const date = new Date(Date.now() - (29 - i) * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    return data.days?.find((d) => d.date === date) || { date, total: 0, orders: 0 };
  });
  return (
    <>
      <Head title={`Hello ${me.name.split(' ')[0]}`} />
      <div className="stack">
        <div className="tiles">
          {orders ? <>
          <Link className="tile-n" href="/admin/orders?status=received"><strong>{n('received')}</strong><span>New orders</span></Link>
          <Link className="tile-n" href="/admin/orders?status=paid"><strong>{n('paid')}</strong><span>Designs to approve</span></Link>
          <Link className="tile-n" href="/admin/production"><strong>{making}</strong><span>In production</span></Link>
          <Link className="tile-n" href="/admin/orders?status=ready"><strong>{n('ready')}</strong><span>Ready to send</span></Link>
          <Link className="tile-n" href="/admin/orders?status=shipped"><strong>{n('shipped')}</strong><span>On the way</span></Link>
          </> : null}
          {data.refunds ? <Link className="tile-n" href="/admin/orders?refunds=waiting"><strong>{data.refunds}</strong><span>Refunds to agree to</span></Link> : null}
          {can('return') ? <Link className="tile-n" href="/admin/returns"><strong>{data.returns}</strong><span>Open returns</span></Link> : null}
          {can('people') ? <Link className="tile-n" href="/admin/reviews"><strong>{data.waitingReviews}</strong><span>Reviews to read</span></Link> : null}
          {can('stock shoes') ? <Link className="tile-n" href="/admin/stock"><strong>{data.low}</strong><span>Low on the shelf</span></Link> : null}
        </div>
        {orders ? <div className={data.days ? 'split' : ''}>
          <section className="panel flush">
            <div style={{ padding: '16px 20px' }}><h2>{data.lateCount ? `${plural(data.lateCount, 'order is', 'orders are')} late` : 'Nothing is late'}</h2></div>
            {data.late.length ? (
              <div className="table-wrap"><table className="t"><thead><tr><th>Order</th><th>Customer</th><th>Stage</th><th>Promised for</th><th className="r">Late</th></tr></thead>
                <tbody>{data.late.map((o) => <tr key={o.number}><td><Link href={`/admin/orders/${o.number}`}>{o.number}</Link></td><td>{o.customer.name}</td><td><Chip s={o.status}>{lists.flow.find((f) => f[0] === o.status)?.[1]}</Chip></td><td>{day(o.eta.to)}</td><td className="r">{plural(o.late, 'day')}</td></tr>)}</tbody></table></div>
            ) : <p style={{ padding: '0 20px 20px' }} className="small-text">Orders that stay longer at a stage than planned, or miss their date, appear here.</p>}
          </section>
          {data.days ? (
            <section className="panel">
              <div><h2>Last 30 days</h2><p className="small-text">{plural(data.money.orders, 'paid order')}</p></div>
              <strong style={{ fontSize: '1.75rem', letterSpacing: '-0.03em', fontWeight: 600 }}>{money(data.money.total - data.money.refunded)}</strong>
              <div className="bars" role="img" aria-label={`Sales by day, highest ${money(top)}`}>{days.map((d) => <div key={d.date} style={{ height: `${Math.max(d.total ? 3 : 1, (d.total / top) * 100)}%`, opacity: d.total ? 1 : 0.25 }} title={`${day(d.date)}: ${money(d.total)}, ${plural(d.orders, 'order')}`} />)}</div>
              <div className="row small-text"><span>{day(days[0].date)}</span><span>Today</span></div>
            </section>
          ) : null}
        </div> : null}
        {open.length ? (
          <section className="panel">
            <h2>Before the shop goes live</h2>
            <ul className="log">{open.map((c) => <li key={c.name}><b>{c.name}</b><small>{c.help}</small></li>)}</ul>
          </section>
        ) : null}
        {health.data?.paidButWaiting ? <p className="note bad">{plural(health.data.paidButWaiting, 'cancelled order')} still {health.data.paidButWaiting === 1 ? 'has' : 'have'} the customer&apos;s money. <Link href="/admin/orders?status=cancelled&payment=paid">Refund now</Link></p> : null}
      </div>
    </>
  );
}
