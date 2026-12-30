'use client';
import Link from 'next/link';
import { useState } from 'react';
import Picture from '../Picture';
import { Head, useAdmin, useLoad, Wait } from './ui';
import { api } from '@/lib/client';
import { day, plural } from '@/lib/format';

const LANES = ['paid', 'approved', 'queued', 'making', 'quality', 'packing', 'ready'];
export default function Production() {
  const { lists, can, run } = useAdmin();
  const [team, setTeam] = useState('');
  const [over, setOver] = useState('');
  const { data, error, again } = useLoad(`/orders/board?team=${team}`);
  const names = Object.fromEntries(lists.flow);
  const may = can('make stage');
  const move = async (number, to) => {
    await run(() => api(`/admin/orders/${number}/status`, { body: { to } }), `${number}: ${names[to]}`);
    again();
  };
  return (
    <>
      <Head title="Production">
        <div className="filters" style={{ margin: 0 }}><select aria-label="Team" value={team} onChange={(e) => setTeam(e.target.value)}><option value="">All teams</option>{lists.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
      </Head>
      {!data ? <Wait error={error} /> : (
        <div className="board">
          {LANES.map((lane, i) => {
            const rows = data.rows.filter((o) => o.status === lane || (lane === 'paid' && o.status === 'received'));
            return (
              <section key={lane} className={`lane ${over === lane ? 'over' : ''}`} onDragOver={(e) => { if (may) { e.preventDefault(); setOver(lane); } }} onDragLeave={() => setOver('')} onDrop={(e) => { e.preventDefault(); setOver(''); const [n, from] = e.dataTransfer.getData('text/plain').split('|'); if (n && from !== lane) move(n, lane); }}>
                <h2>{lane === 'paid' ? 'To approve' : names[lane]}<span>{rows.length}</span></h2>
                {rows.map((o) => (
                  <article key={o.number} className="job" draggable={may} onDragStart={(e) => e.dataTransfer.setData('text/plain', `${o.number}|${o.status}`)}>
                    <Picture src={o.items[0].image} alt="" sizes="210px" />
                    <div className="row"><Link href={`/admin/orders/${o.number}`}><b>{o.number}</b></Link><span className={o.late ? 'err' : 'hint'}>{o.late ? `${plural(o.late, 'day')} late` : day(o.eta.to)}</span></div>
                    {o.items.map((x) => <span key={x._id} className="small-text">{x.name}, {x.option}, {x.sizeText?.split(' (')[0]} x{x.qty}</span>)}
                    <div className="acts">
                      <a className="link" href={`/admin/print/${o.number}/sheet`} target="_blank" rel="noreferrer">Sheet</a>
                      {may && LANES[i + 1] ? <button type="button" className="link" onClick={() => move(o.number, LANES[i + 1])}>To: {names[LANES[i + 1]]}</button> : null}
                    </div>
                  </article>
                ))}
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
