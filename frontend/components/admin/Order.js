'use client';
import Link from 'next/link';
import { useState } from 'react';
import AddressFields from '../AddressFields';
import Dialog from '../Dialog';
import Field from '../Field';
import Picture from '../Picture';
import { Chip, Head, METHOD, PAY, useAdmin, useLoad, Wait } from './ui';
import { api } from '@/lib/client';
import { courierUrl, day, money, plural, time } from '@/lib/format';

const NEXT = { paid: 'Approve the design', approved: 'Put in the queue', queued: 'Start production', making: 'Start the quality check', quality: 'Passed, pack it', packing: 'Packed, ready to send' };

const waiting = (o) => o.refundRequests?.filter((r) => r.status === 'waiting').length || 0;
const refundText = (now, before) => (waiting(now) > waiting(before) ? 'Saved. A second person has to agree to this refund.' : now.payment.refunds.at(-1)?.status === 'checking' ? 'Razorpay has not answered yet. We keep asking.' : 'Refunded.');

export default function Order({ number }) {
  const { lists, can, run, me, say } = useAdmin();
  const { data, setData, error } = useLoad(`/orders/${number}`);
  const [dialog, setDialog] = useState('');
  const [f, setF] = useState({});
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  if (!data) return <><Head title={number} /><Wait error={error} /></>;
  const { order: o, messages, otherOrders } = data;
  const base = `/admin/orders/${o.number}`;
  const names = Object.fromEntries([...lists.flow, ...lists.closed]);
  const ships = Object.fromEntries(lists.shipment);
  const backs = Object.fromEntries(lists.returns);
  const at = lists.flow.findIndex((s) => s[0] === o.status);
  const closed = ['cancelled', 'refunded'].includes(o.status);
  const cod = o.payment.method === 'cod';
  const paid = ['paid', 'partly-refunded'].includes(o.payment.status);
  const next = lists.flow[o.status === 'received' && cod ? at + 2 : at + 1];

  const go = async (path, body, ok, method) => {
    setBusy(true);
    const r = await run(() => api(base + path, { body, method }), ok);
    if (r?.order) setData(r);
    setBusy(false);
    return r;
  };
  const openDialog = (name, start = {}) => {
    setF(start);
    setDialog(name);
  };
  const done = (r) => r && setDialog('');
  const x = (key, label, more = {}) => <Field label={label} value={f[key] ?? ''} onChange={(e) => setF({ ...f, [key]: e.target.value })} {...more} />;
  const stepBtn = () => {
    if (closed || !next) return null;
    if (o.status === 'received' && !cod) return can('refund') ? <button type="button" className="btn" onClick={() => openDialog('payment')}>Record the payment</button> : null;
    if (o.status === 'ready') return can('ship') ? <button type="button" className="btn" onClick={() => (o.shipment?.courier ? go('/shipment/status', { to: 'picked' }, 'The parcel is on its way.') : openDialog('parcel', { boxes: 1 }))}>{o.shipment?.courier ? 'Courier has picked it up' : 'Make the parcel'}</button> : null;
    if (o.status === 'shipped') return can('send ship') ? <button type="button" className="btn" disabled={busy} onClick={() => go('/shipment/status', { to: 'delivered' }, 'Delivered.')}>Delivered{cod && !paid ? ', money received' : ''}</button> : null;
    return can('make stage') ? <button type="button" className="btn" disabled={busy} onClick={() => go('/status', { to: next[0] }, `Moved to ${next[1]}.`)}>{NEXT[o.status] || (cod ? 'Approve the design' : next[1])}</button> : null;
  };
  return (
    <>
      <Head title={o.number}>
        {can('invoice') && !o.invoice?.number && (paid || cod) && !closed ? <button type="button" className="btn line" disabled={busy} onClick={() => go('/invoice', null, 'The invoice is made.', 'POST')}>Make invoice</button> : null}
        {o.invoice?.number && can('money') ? <a className="btn line" href={`/admin/print/${o.number}/invoice`} target="_blank" rel="noreferrer">Invoice {o.invoice.number}</a> : null}
        <a className="btn line" href={`/admin/print/${o.number}/sheet`} target="_blank" rel="noreferrer">Design sheet</a>
        {o.shipment?.courier && can('contact') ? <a className="btn line" href={`/admin/print/${o.number}/label`} target="_blank" rel="noreferrer">Label</a> : null}
        {stepBtn()}
      </Head>
      <div className="stack">
        <section className="panel">
          <div className="row">
            <p><Chip s={o.status}>{names[o.status]}</Chip> &nbsp; Ordered {time(o.createdAt)}. {closed || o.status === 'delivered' ? '' : `Promised for ${day(o.eta.from)} to ${day(o.eta.to)}.`} {o.late ? <span className="err">{plural(o.late, 'day')} late.</span> : null}</p>
            {can('stage') && !closed ? <button type="button" className="link" onClick={() => openDialog('stage', { to: '' })}>Move to another stage</button> : null}
          </div>
          {closed ? null : <div className="stagebar">{lists.flow.filter((s) => !(cod && s[0] === 'paid')).map(([k, n]) => { const i = lists.flow.findIndex((s) => s[0] === k); return <span key={k} className={`${i <= at ? 'done' : ''} ${i === at ? 'now' : ''}`}>{n}</span>; })}</div>}
          {o.status === 'cancelled' && can('money') && paid ? <p className="note bad">The customer&apos;s money has not gone back yet.</p> : null}
        </section>

        <div className="split">
          <div className="stack">
            <section className="panel">
              <h2>{plural(o.items.reduce((t, i) => t + i.qty, 0), 'pair or piece', 'pairs or pieces')}</h2>
              <div>
                {o.items.map((i) => (
                  <article className="o-item" key={i._id}>
                    <Picture src={i.image} alt="" sizes="112px" />
                    <div>
                      <h3>{i.name}</h3>
                      <p>{i.option} {i.customised ? <span className="chip">Own design</span> : null} {i.fromStock ? <span className="chip ok">From the shelf</span> : null}</p>
                      <p className="small-text">{i.sku}{i.sizeText ? `, ${i.sizeText}` : ''}, {i.qty}x</p>
                      {i.note ? <p className="note" style={{ marginTop: 6 }}>{i.note}</p> : null}
                      {i.breakdown?.length > 1 ? <details className="small-text"><summary>Price in detail</summary>{i.breakdown.map((b, n) => <p key={n} className="row" style={{ flexWrap: 'nowrap' }}><span>{b.label}</span><span className="num">{money(b.value)}</span></p>)}</details> : null}
                    </div>
                    {can('money') ? <p className="num">{money(i.lineTotal)}</p> : null}
                  </article>
                ))}
              </div>
            </section>

            {o.returns.length ? (
              <section className="panel">
                <h2>Returns</h2>
                {o.returns.map((r) => {
                  const shut = ['refunded', 'replaced', 'declined'].includes(r.status);
                  return (
                    <div key={r._id} className="stack">
                      <p><Chip s={r.status}>{backs[r.status]}</Chip> &nbsp; {{ return: 'Give back', exchange: 'Exchange', repair: 'Repair' }[r.kind]}: {r.reason}. {r.text}</p>
                      <ul className="log">{r.history.map((h, n) => <li key={n}>{backs[h.status]}{h.note ? `: ${h.note}` : ''}<small>{time(h.at)}, {h.by}</small></li>)}</ul>
                      {can('return') && !shut ? <div className="acts">{lists.returns.filter((s) => s[0] !== 'asked' && s[0] !== r.status).map(([k, n]) => <button key={k} type="button" className="btn line" disabled={busy} onClick={() => go(`/returns/${r._id}`, { to: k }, `Return: ${n}`)}>{n}</button>)}</div> : null}
                    </div>
                  );
                })}
              </section>
            ) : null}

            <section className="panel">
              <h2>History</h2>
              <ul className="log">{[...o.history].reverse().map((h, n) => <li key={n}>{names[h.status]}{h.note ? `: ${h.note}` : ''}<small>{time(h.at)}, {h.by}</small></li>)}</ul>
            </section>
            {messages.length ? <section className="panel"><h2>Messages to the customer</h2><ul className="log">{messages.map((m) => <li key={m._id}><details><summary>{m.subject} <Chip s={m.status}>{{ sent: 'Sent', logged: 'Not sent, no email set up', failed: 'Failed' }[m.status]}</Chip></summary>{m.body ? <p style={{ whiteSpace: 'pre-wrap' }}>{m.body}</p> : null}{m.error ? <p className="err">{m.error}</p> : null}</details><small>{time(m.createdAt)}, {m.by}</small></li>)}</ul></section> : null}
          </div>

          <aside className="stack">
            <section className="panel">
              <div className="row"><h2>Customer</h2>{can('msg') ? <button type="button" className="link" onClick={() => openDialog('message', { subject: `Your order ${o.number}`, body: `Hello ${o.customer.name.split(' ')[0]}, ` })}>Write</button> : null}</div>
              <div>
                <p><b>{o.customer.name}</b></p>
                {o.customer.phone ? <p><a href={`tel:+91${o.customer.phone}`}>{o.customer.phone}</a>, <a href={`https://wa.me/91${o.customer.phone}?text=${encodeURIComponent(`Hello ${o.customer.name.split(' ')[0]}, about your order ${o.number}: `)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a></p> : null}
                {o.customer.email ? <p>{can('people') ? <Link href={`/admin/customers/${encodeURIComponent(o.customer.email)}`}>{o.customer.email}</Link> : o.customer.email}</p> : null}
                {otherOrders ? <p className="small-text">{plural(otherOrders, 'more order')}</p> : null}
              </div>
              <div>
                <p className="hint">Delivery address</p>
                <p>{o.shipTo.name ? <>{o.shipTo.name}<br /></> : null}{o.shipTo.line1 ? <>{o.shipTo.line1}{o.shipTo.line2 ? `, ${o.shipTo.line2}` : ''}<br /></> : null}{o.shipTo.city} {o.shipTo.pin}, {o.shipTo.state}</p>
                {can('stage') && can('contact') && at < 8 && !closed ? <button type="button" className="link small-text" onClick={() => openDialog('address', { ...o.shipTo })}>Change</button> : null}
              </div>
              {o.billTo?.line1 ? <div><p className="hint">Invoice address</p><p>{o.billTo.name ? `${o.billTo.name}, ` : ''}{o.billTo.line1}, {o.billTo.city} {o.billTo.pin}, {o.billTo.state}{o.billTo.gstin ? <><br />GSTIN {o.billTo.gstin}</> : null}</p></div> : null}
            </section>

            <section className="panel">
              <div className="row"><h2>Payment</h2><Chip s={o.payment.status}>{cod && !paid ? 'On delivery' : PAY[o.payment.status]}</Chip></div>
              {o.totals ? (
                <dl className="kv">
                  <div><dt>Subtotal</dt><dd>{money(o.totals.sub)}</dd></div>
                  {o.totals.discount ? <div><dt>Discount, {o.coupon?.code}</dt><dd>−{money(o.totals.discount)}</dd></div> : null}
                  <div><dt>{o.delivery.name}</dt><dd>{money(o.totals.shipping)}</dd></div>
                  <div><dt>GST{o.totals.inclusive ? ', included' : ''}</dt><dd>{money(o.totals.tax)}</dd></div>
                  <div className="sum-line"><dt>Total</dt><dd>{money(o.totals.total)}</dd></div>
                  {o.payment.refunded ? <div><dt>Paid back</dt><dd>−{money(o.payment.refunded)}</dd></div> : null}
                  <div><dt>How</dt><dd>{METHOD[o.payment.method]}</dd></div>
                  {o.payment.reference ? <div><dt>Reference</dt><dd>{o.payment.reference}</dd></div> : null}
                  {o.payment.refunds?.map((r) => <div key={r._id}><dt>Refund, {day(r.at)}</dt><dd>{money(r.amount)}{r.status === 'checking' ? ', waiting for Razorpay' : r.status === 'failed' ? ', refused' : r.reference ? `, ${r.reference}` : ''}{r.status === 'checking' && can('refund') ? <> <button type="button" className="link" disabled={busy} onClick={() => go(`/refund/${r._id}/check`, null, 'Asked again.', 'POST')}>Ask again</button></> : null}</dd></div>)}
                </dl>
              ) : <p className="small-text">{METHOD[o.payment.method]}{o.collect ? `, the courier collects ${money(o.collect)}` : ''}</p>}
              {o.refundRequests?.filter((r) => r.status === 'waiting').map((r) => (
                <div key={r._id} className="note stack">
                  <p>{r.by} asks for a refund of <b>{money(r.amount)}</b>: {r.reason}. A second person has to agree.</p>
                  {can('refund') ? <div className="acts">{r.byId === me.id ? null : <button type="button" className="btn" disabled={busy} onClick={() => go(`/refund-requests/${r._id}`, { ok: true }, 'Refunded.')}>Agree and refund</button>}<button type="button" className="btn line" disabled={busy} onClick={() => go(`/refund-requests/${r._id}`, { ok: false }, 'The request is closed.')}>{r.byId === me.id ? 'Take it back' : 'Decline'}</button></div> : null}
                </div>
              ))}
              {can('refund') ? (
                <div className="acts">
                  {!paid && o.payment.status !== 'refunded' && !closed && (o.status !== 'received' || cod) ? <button type="button" className="btn line" onClick={() => openDialog('payment')}>Record the payment</button> : null}
                  {paid ? <button type="button" className="btn line" onClick={() => openDialog('refund', { amount: o.payment.amount - o.payment.refunded })}>Refund</button> : null}
                </div>
              ) : null}
            </section>

            <section className="panel">
              <div className="row"><h2>Parcel</h2>{o.shipment?.status ? <Chip s={o.shipment.status === 'failed' ? 'failed' : 'ready'}>{ships[o.shipment.status]}</Chip> : null}</div>
              {o.shipment?.courier ? (
                <>
                  <p>{o.shipment.courier}{o.shipment.tracking ? `, ${o.shipment.tracking}` : ''} {o.shipment.url ? <a href={o.shipment.url} target="_blank" rel="noopener noreferrer">Track</a> : null}</p>
                  {can('ship send') && !closed && o.status !== 'delivered' ? <Field label="Parcel status" as="select" value="" onChange={(e) => (e.target.value === 'failed' ? openDialog('failed') : go('/shipment/status', { to: e.target.value }, 'Parcel updated.'))}><option value="">Change to</option>{lists.shipment.filter((s) => s[0] !== o.shipment.status).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</Field> : null}
                  <ul className="log">{[...o.shipment.history].reverse().map((h, n) => <li key={n}>{ships[h.status]}{h.note ? `: ${h.note}` : ''}<small>{time(h.at)}, {h.by}</small></li>)}</ul>
                </>
              ) : <p className="small-text">No parcel yet.</p>}
              {can('ship') && !closed ? <button type="button" className="btn line" onClick={() => openDialog('parcel', { courier: o.shipment?.courier, tracking: o.shipment?.tracking, url: o.shipment?.url, weight: o.shipment?.weight, boxes: o.shipment?.boxes || 1 })}>{o.shipment?.courier ? 'Change the parcel' : 'Make the parcel'}</button> : null}
            </section>

            <section className="panel">
              <h2>Workshop</h2>
              <Field label="Team" as="select" value={o.team || ''} disabled={!can('team')} onChange={(e) => go('/team', { team: e.target.value }, 'Given to the team.', 'PUT')}><option value="">None</option>{lists.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Field>
              {o.notes.length ? <ul className="log">{o.notes.map((n) => <li key={n._id}>{n.text}<small>{time(n.at)}, {n.by}</small></li>)}</ul> : null}
              {can('notes') ? (
                <form className="stack" onSubmit={async (e) => { e.preventDefault(); if (await go('/notes', { text: note }, 'Note saved.')) setNote(''); }}>
                  <Field label="Internal note" as="textarea" value={note} onChange={(e) => setNote(e.target.value)} />
                  <button className="btn line" disabled={!note.trim() || busy}>Save the note</button>
                </form>
              ) : null}
            </section>
            {can('cancel') && at >= 0 && at < 8 ? <button type="button" className="link err" style={{ justifySelf: 'start' }} onClick={() => openDialog('cancel')}>Cancel this order</button> : null}
          </aside>
        </div>
      </div>

      <Dialog title="Move to another stage" open={dialog === 'stage'} onClose={() => setDialog('')}>
        {x('to', 'Stage', { as: 'select', children: [<option key="" value="">Choose</option>, ...lists.flow.filter((s) => s[0] !== o.status).map(([k, n]) => <option key={k} value={k}>{n}</option>)] })}
        {x('note', 'Note, if needed', { hint: 'Kept in the history' })}
        <p className="hint">The customer gets the message of the new stage.</p>
        <button type="button" className="btn" disabled={!f.to || busy} onClick={async () => done(await go('/status', { to: f.to, note: f.note || '' }, 'Moved.'))}>Move</button>
      </Dialog>
      <Dialog title="Record the payment" open={dialog === 'payment'} onClose={() => setDialog('')}>
        <p>Use this when the money came by bank transfer or UPI. Razorpay payments arrive by themselves.</p>
        {x('reference', 'Bank or UPI reference')}
        <button type="button" className="btn" disabled={busy || !f.reference} onClick={async () => done(await go('/payment', { reference: f.reference }, 'Payment recorded.'))}>The money has arrived{o.totals ? `, ${money(o.totals.total)}` : ''}</button>
      </Dialog>
      <Dialog title="Refund" open={dialog === 'refund'} onClose={() => setDialog('')}>
        <p>{o.payment.method === 'razorpay' && o.payment.gatewayPaymentId ? 'Razorpay sends the money back to the customer.' : 'Pay the money back by bank or UPI, then record it here.'}</p>
        {x('amount', 'Amount in rupees', { type: 'number', min: 1 })}
        {x('reason', 'Reason')}
        {o.payment.method === 'razorpay' ? null : x('reference', 'Reference of your transfer')}
        <button type="button" className="btn red" disabled={busy || !f.reason} onClick={async () => { const r = await go('/refund', { amount: Number(f.amount), reason: f.reason, reference: f.reference || '' }); if (r) { done(r); say(refundText(r.order, o)); } }}>Refund {money(f.amount)}</button>
      </Dialog>
      <Dialog title="Parcel" open={dialog === 'parcel'} onClose={() => setDialog('')}>
        {x('courier', 'Courier', { as: 'select', onChange: (e) => setF({ ...f, courier: e.target.value, url: courierUrl(lists.couriers, e.target.value, f.url) }), children: [<option key="" value="">Choose</option>, ...lists.couriers.map((c) => <option key={c.id}>{c.name}</option>)] })}
        {x('tracking', 'Tracking number')}
        {x('url', 'Tracking address', { type: 'url', hint: 'The customer opens this link' })}
        <div className="two-col">{x('weight', 'Weight in kg', { type: 'number', step: '0.1', min: 0 })}{x('boxes', 'Boxes', { type: 'number', min: 1 })}</div>
        <button type="button" className="btn" disabled={busy || !f.courier} onClick={async () => done(await go('/shipment', { courier: f.courier, tracking: f.tracking || '', url: f.url || '', weight: f.weight ? Number(f.weight) : null, boxes: Number(f.boxes) || 1 }, 'Parcel saved.', 'PUT'))}>Save</button>
      </Dialog>
      <Dialog title="Delivery failed" open={dialog === 'failed'} onClose={() => setDialog('')}>
        {x('note', 'What did the courier say?', { hint: 'The customer reads this in the message' })}
        <button type="button" className="btn" disabled={busy} onClick={async () => done(await go('/shipment/status', { to: 'failed', note: f.note || '' }, 'Parcel updated.'))}>Save and tell the customer</button>
      </Dialog>
      <Dialog title="Cancel this order" open={dialog === 'cancel'} onClose={() => setDialog('')}>
        <p>Stock and coupon go back. This cannot be undone. {paid ? 'Refund the payment afterwards.' : ''}</p>
        {x('note', 'Reason', { hint: 'The customer reads this in the message' })}
        <button type="button" className="btn red" disabled={busy || !f.note} onClick={async () => done(await go('/status', { to: 'cancelled', note: f.note }, 'Cancelled.'))}>Cancel the order</button>
      </Dialog>
      <Dialog title="Change the address" open={dialog === 'address'} onClose={() => setDialog('')}>
        <div className="form"><AddressFields value={f} onChange={setF} states={lists.states} /></div>
        <button type="button" className="btn" disabled={busy} onClick={async () => done(await go('/address', { name: f.name, phone: f.phone || '', line1: f.line1, line2: f.line2 || '', city: f.city, state: f.state, pin: f.pin }, 'Address saved.', 'PUT'))}>Save</button>
      </Dialog>
      <Dialog title="Write to the customer" open={dialog === 'message'} onClose={() => setDialog('')}>
        {x('subject', 'Subject')}
        {x('body', 'Message', { as: 'textarea', rows: 8, hint: '{link} becomes the link to the order' })}
        <button type="button" className="btn" disabled={busy} onClick={async () => { const r = await go('/message', { subject: f.subject, body: f.body }, ''); if (r) { done(r); run(async () => {}, r.messages[0]?.status === 'sent' ? 'Sent.' : 'Saved, but not sent: email is not set up.'); } }}>Send</button>
      </Dialog>
    </>
  );
}
