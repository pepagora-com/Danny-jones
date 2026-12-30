'use client';
import { useState } from 'react';
import Field from '../Field';
import Stars from '../Stars';
import { Chip, Head, useAdmin, useLoad, Wait } from './ui';
import { api } from '@/lib/client';
import { day } from '@/lib/format';
export default function Reviews() {
  const { run } = useAdmin();
  const { data, error, again } = useLoad('/reviews');
  const [reply, setReply] = useState({});
  if (!data) return <><Head title="Reviews" /><Wait error={error} /></>;
  const save = (r, status) => run(() => api(`/admin/reviews/${r._id}`, { method: 'PUT', body: { status, reply: reply[r._id] ?? r.reply ?? '' } }), 'Saved.').then(again);
  return (
    <>
      <Head title="Reviews" />
      <p className="note" style={{ marginBottom: 14 }}>Only customers with a delivered order can write one. Show fair criticism too: hiding honest reviews can break consumer law and the rules of Google.</p>
      <div className="stack">
        {data.rows.map((r) => (
          <article key={r._id} className="panel">
            <div className="row"><span><Stars value={r.rating} /> &nbsp; <b>{r.product?.name}</b>, {r.name}, {day(r.createdAt)}</span><Chip s={r.status}>{{ waiting: 'Waiting', shown: 'Shown', hidden: 'Hidden' }[r.status]}</Chip></div>
            <p>{r.text}</p>
            <Field label="Answer of the shop" value={reply[r._id] ?? r.reply ?? ''} onChange={(e) => setReply({ ...reply, [r._id]: e.target.value })} />
            <div className="acts"><button type="button" className="btn" onClick={() => save(r, 'shown')}>{r.status === 'shown' ? 'Save' : 'Show'}</button>{r.status !== 'hidden' ? <button type="button" className="btn line" onClick={() => save(r, 'hidden')}>Hide</button> : null}</div>
          </article>
        ))}
        {data.rows.length ? null : <p>No reviews yet.</p>}
      </div>
    </>
  );
}
