import { Router } from 'express';
import { z } from 'zod';
import { Order, Outbox, Product, Staff } from '../../models/index.js';
import { need } from '../../middleware/auth.js';
import { bad, conflict, denied, missing, parse } from '../../lib/errors.js';
import { FLOW, RETURN, ROLES, SHIPMENT, STATUS_NAME } from '../../lib/constants.js';
import { csvCell, escapeRegex, page, text } from '../../lib/util.js';
import { checkMove, checkRefund, makeInvoice, markPaid, refund, sendRefund, setStatus } from '../../services/orders.js';
import { workshopSheet } from '../../services/designs.js';
import { fill, notify, sendMail, withoutKeys } from '../../services/mail.js';
import { record } from '../../services/site.js';
import { shop } from '../../services/settings.js';

const r = Router();
r.use(need('orders'));
const OPEN = FLOW.map((s) => s[0]).filter((s) => s !== 'delivered');

/** Take out what this member of staff may not see. */
function redact(o, can) {
  const x = typeof o.toObject === 'function' ? o.toObject() : { ...o };
  delete x.accessKey;
  delete x.idempotencyKey;
  // What the courier has to collect goes on the parcel label
  if ((can('ship') || can('money')) && x.payment?.method === 'cod' && x.payment.status === 'pending') x.collect = x.totals?.total;
  if (!can('money')) {
    delete x.refundRequests;
    delete x.totals;
    delete x.coupon;
    x.payment = { status: x.payment?.status, method: x.payment?.method };
    x.items = x.items?.map(({ unitPrice, lineTotal, breakdown, tax, taxable, taxRate, ...i }) => i);
  }
  if (!can('contact')) {
    x.customer = { name: x.customer?.name };
    x.shipTo = { city: x.shipTo?.city, state: x.shipTo?.state };
    delete x.billTo;
  }
  return x;
}

/** An email in the log. The text is for those who write to customers; amounts only with that right. */
export function messageFor({ body, ...m }, can) {
  const hide = (s) => (can('money') || !s ? s : s.replace(/₹\s?[\d,.]*\d/g, '₹ …'));
  return { ...m, subject: hide(m.subject), ...(can('msg') ? { body: hide(body) } : {}) };
}

/** Days an order has waited longer than planned at its stage, or past its date. */
function late(o, days = {}) {
  if (['delivered', 'cancelled', 'refunded'].includes(o.status)) return 0;
  const over = (Date.now() - new Date(o.eta?.to || Date.now())) / 864e5;
  if (over > 0) return Math.ceil(over);
  const at = [...o.history].reverse().find((h) => h.status === o.status)?.at || o.createdAt;
  const wait = (Date.now() - new Date(at)) / 864e5 - (days[o.status] ?? 99);
  return wait > 0 ? Math.ceil(wait) : 0;
}

function filter(q, can) {
  const f = {};
  const s = text(q.status);
  if (s === 'open') f.status = { $in: OPEN };
  else if (s) f.status = s;
  if (text(q.payment)) f['payment.status'] = text(q.payment);
  if (text(q.team)) f.team = text(q.team);
  if (text(q.refunds)) f.refundRequests = { $elemMatch: { status: 'waiting' } };
  if (text(q.returns)) f['returns.0'] = { $exists: true };
  const from = new Date(text(q.from));
  const to = new Date(text(q.to));
  if (!Number.isNaN(+from) || !Number.isNaN(+to))
    f.createdAt = { ...(Number.isNaN(+from) ? {} : { $gte: from }), ...(Number.isNaN(+to) ? {} : { $lt: new Date(+to + 864e5) }) };
  const words = text(q.q, 80);
  if (words) {
    const re = new RegExp(escapeRegex(words), 'i');
    f.$or = [{ number: re }, { 'customer.name': re }, { 'items.name': re }, { 'shipment.tracking': re }, ...(can('contact') ? [{ 'customer.email': re }, { 'customer.phone': re }] : [])];
  }
  return f;
}

r.get('/', async (req, res) => {
  const { limit, skip, number } = page(req.query, 25);
  const f = filter(req.query, req.can);
  const { status, ...rest } = f;
  const [{ settings }, rows, total, counts] = await Promise.all([
    shop(),
    Order.find(f).sort({ createdAt: text(req.query.sort) === 'old' ? 1 : -1 }).skip(skip).limit(limit).select('-items.design -items.breakdown').lean(),
    Order.countDocuments(f),
    Order.aggregate([{ $match: rest }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
  ]);
  res.json({ rows: rows.map((o) => ({ ...redact(o, req.can), late: late(o, settings.stageDays) })), total, page: number, pages: Math.ceil(total / limit), counts: Object.fromEntries(counts.map((c) => [c._id, c.n])) });
});

r.get('/board', async (req, res) => {
  const { settings } = await shop();
  const f = { status: { $in: ['paid', 'received', 'approved', 'queued', 'making', 'quality', 'packing', 'ready'] }, $or: [{ 'payment.status': { $in: ['paid', 'partly-refunded'] } }, { 'payment.method': 'cod' }] };
  if (text(req.query.team)) f.team = text(req.query.team);
  const rows = await Order.find(f).sort('eta.to').limit(500).select('-items.design -items.breakdown').lean();
  res.json({ rows: rows.map((o) => ({ ...redact(o, req.can), late: late(o, settings.stageDays) })) });
});

r.get('/export.csv', need('money'), async (req, res) => {
  const rows = await Order.find(filter(req.query, req.can)).sort('-createdAt').limit(20000).select('-items.design -items.breakdown').lean();
  const contact = req.can('contact');
  const head = ['Order', 'Date', 'Stage', 'Payment', 'Method', 'Reference', 'Customer', ...(contact ? ['Email', 'Mobile'] : []), 'City', 'State', 'PIN', 'Items', 'Pairs', 'Subtotal', 'Discount', 'Coupon', 'Delivery', 'GST', 'CGST', 'SGST', 'IGST', 'Total', 'Refunded', 'Invoice', 'Courier', 'Tracking'];
  const body = rows.map((o) =>
    [o.number, o.createdAt.toISOString().slice(0, 10), STATUS_NAME[o.status], o.payment.status, o.payment.method, o.payment.reference, o.customer.name, ...(contact ? [o.customer.email, o.customer.phone] : []), o.shipTo.city, o.shipTo.state, o.shipTo.pin,
      o.items.map((i) => `${i.name}, ${i.option || ''} ${i.sizeText} x ${i.qty}`).join('; '), o.items.reduce((t, i) => t + i.qty, 0),
      ...['sub', 'discount'].map((k) => o.totals[k]), o.coupon?.code, o.totals.shipping, ...['tax', 'cgst', 'sgst', 'igst'].map((k) => Math.round((o.totals[k] || 0) * 100) / 100), o.totals.total, o.payment.refunded, o.invoice?.number, o.shipment?.courier, o.shipment?.tracking]
      .map(csvCell).join(','),
  );
  record(req, 'Exported orders', `${rows.length} orders`);
  res.type('text/csv').attachment(`orders-${new Date().toISOString().slice(0, 10)}.csv`).send('\ufeff' + [head.join(','), ...body].join('\r\n'));
});

async function load(req) {
  const o = await Order.findOne({ number: text(req.params.number).toUpperCase() }).select('+accessKey');
  if (!o) throw missing('This order');
  return o;
}
async function answer(req, res, o) {
  const [{ settings }, messages, others] = await Promise.all([
    shop(),
    Outbox.find({ order: o._id }).sort('-createdAt').limit(30).select(req.can('contact') ? '' : '-to').lean(),
    req.can('contact') ? Order.countDocuments({ 'customer.email': o.customer.email, _id: { $ne: o._id } }) : 0,
  ]);
  res.json({ order: { ...redact(o, req.can), late: late(o, settings.stageDays) }, messages: messages.map((m) => messageFor(m, req.can)), otherOrders: others, seller: settings.seller });
}

r.get('/:number', async (req, res) => answer(req, res, await load(req)));

/** The full making instructions of every pair. */
r.get('/:number/sheet', async (req, res) => {
  const o = await load(req);
  await shop();
  const products = Object.fromEntries((await Product.find({ _id: { $in: o.items.map((i) => i.product) } }).lean()).map((p) => [String(p._id), p]));
  res.json({
    number: o.number, at: o.createdAt, eta: o.eta, team: o.team,
    items: o.items.map((i) => {
      const p = products[String(i.product)];
      const base = { id: i._id, name: i.name, sku: i.sku, option: i.option, sizeText: i.sizeText, qty: i.qty, note: i.note, image: i.image, fromStock: i.fromStock, slug: i.slug, customised: i.customised };
      return i.design && p ? { ...base, sheet: workshopSheet(p, o, i), design: i.design } : base;
    }),
  });
});

/** Move many orders one step; each is checked on its own. */
r.post('/bulk/status', async (req, res) => {
  const d = parse(z.object({ numbers: z.array(z.string().max(40)).min(1).max(100), to: z.string().max(20) }), req.body);
  if (d.to === 'cancelled') throw bad('Cancel orders one by one, with a reason.');
  const failed = [];
  let moved = 0;
  for (const number of d.numbers) {
    try {
      const o = await load({ params: { number } });
      checkMove(o, d.to, req.can);
      await setStatus(o, d.to, { by: req.staff.name });
      moved++;
    } catch (e) {
      failed.push({ number, why: e.status ? e.message : 'Something went wrong' });
    }
  }
  record(req, `Moved ${moved} orders to ${STATUS_NAME[d.to]}`, d.numbers.join(', '));
  res.json({ moved, failed });
});

r.post('/:number/status', async (req, res) => {
  const d = parse(z.object({ to: z.string().max(20), note: z.string().trim().max(500).default('') }), req.body);
  const o = await load(req);
  checkMove(o, d.to, req.can);
  if (d.to === 'cancelled' && !d.note) throw bad('Write why the order is cancelled. The customer sees it.', { note: 'Needed' });
  const next = await setStatus(o, d.to, { by: req.staff.name, note: d.note });
  record(req, `Moved to ${STATUS_NAME[d.to]}`, o.number, d.note ? { note: d.note } : undefined);
  await answer(req, res, next);
});

r.post('/:number/payment', need('refund'), async (req, res) => {
  const d = parse(z.object({ reference: z.string().trim().min(2, 'Enter the bank or UPI reference').max(100) }), req.body);
  const o = await load(req);
  if (o.status === 'cancelled') throw bad('This order is cancelled.');
  const next = await markPaid(o._id, { reference: d.reference, method: o.payment.method === 'cod' ? 'cod' : 'manual', by: req.staff.name });
  if (!next) throw bad('This order is already paid.');
  record(req, 'Recorded a payment', o.number, d);
  await answer(req, res, await load(req));
});
r.post('/:number/refund', need('refund'), async (req, res) => {
  const d = parse(z.object({ amount: z.number().positive('Enter an amount'), reason: z.string().trim().min(2, 'Write a reason').max(300), reference: z.string().trim().max(100).default('') }), req.body);
  const o = await load(req);
  checkRefund(o, d.amount);
  const { settings } = await shop();
  const limit = settings.payments?.refundLimit ?? REFUND_LIMIT;
  if (o.payment.refunded + d.amount > limit) {
    if (await secondPerson(req)) {
      const ask = { ...d, by: req.staff.name, byId: req.staff._id };
      const done = await Order.updateOne({ _id: o._id, refundRequests: { $not: { $elemMatch: { status: 'waiting' } } } }, { $push: { refundRequests: ask } });
      if (!done.modifiedCount) throw conflict('A refund of this order already waits for a second person.');
      record(req, 'Asked for a refund', o.number, d);
      return answer(req, res, await load(req));
    }
    record(req, 'Refund without a second person', o.number, { amount: d.amount });
  }
  await refund(o, { ...d, by: req.staff.name });
  record(req, 'Refunded', o.number, d);
  await answer(req, res, await load(req));
});
/** Above this sum for one order a second person has to agree. Changed under Settings, Payments. */
export const REFUND_LIMIT = 20000;
const secondPerson = (req) => Staff.exists({ _id: { $ne: req.staff._id }, active: true, role: { $in: Object.keys(ROLES).filter((k) => ROLES[k].can.includes('refund')) } });

r.post('/:number/refund-requests/:id', need('refund'), async (req, res) => {
  const { ok } = parse(z.object({ ok: z.boolean() }), req.body);
  const o = await load(req);
  const x = o.refundRequests.id(text(req.params.id));
  if (!x) throw missing('This request');
  const other = ok ? { byId: { $ne: req.staff._id } } : {}; // one may take back an own request, not agree to it
  const move = (from, to, by) => Order.updateOne({ _id: o._id, refundRequests: { $elemMatch: { _id: x._id, status: from, ...other } } }, { $set: { 'refundRequests.$.status': to, 'refundRequests.$.decidedBy': by } });
  if (ok && x.byId?.equals(req.staff._id)) throw denied('Another person has to agree to this refund.');
  if (!(await move('waiting', ok ? 'approved' : 'declined', req.staff.name)).modifiedCount) throw conflict('This request is closed.');
  if (ok)
    try {
      await refund(o, { amount: x.amount, reason: x.reason, reference: x.reference, by: `${x.by}, agreed by ${req.staff.name}` });
    } catch (e) {
      await move('approved', 'waiting', null);
      throw e;
    }
  record(req, ok ? 'Agreed to a refund' : 'Declined a refund', o.number, { amount: x.amount, askedBy: x.by });
  await answer(req, res, await load(req));
});
/** The answer of Razorpay got lost: look again now. It also happens by itself. */
r.post('/:number/refund/:id/check', need('refund'), async (req, res) => {
  const o = await load(req);
  const x = o.payment.refunds.id(text(req.params.id));
  if (!x) throw missing('This refund');
  await sendRefund(o._id, x._id, { again: true });
  await answer(req, res, await load(req));
});

r.put('/:number/shipment', need('ship'), async (req, res) => {
  const d = parse(z.object({ courier: z.string().trim().min(2, 'Choose a courier').max(60), tracking: z.string().trim().max(80).default(''), url: z.url({ protocol: /^https$/, error: 'Enter a full https address' }).or(z.literal('')).default(''), weight: z.number().min(0).max(100).nullish(), boxes: z.number().int().min(1).max(50).default(1) }), req.body);
  const o = await load(req);
  if (['cancelled', 'refunded'].includes(o.status)) throw bad('This order is closed.');
  const fresh = !o.shipment?.courier;
  Object.assign(o.shipment, d);
  if (fresh) {
    o.shipment.status = 'label';
    o.shipment.history.push({ status: 'label', by: req.staff.name });
  }
  await o.save();
  record(req, fresh ? 'Made a parcel' : 'Changed a parcel', o.number, d);
  await answer(req, res, o);
});
r.post('/:number/shipment/status', need('ship', 'send'), async (req, res) => {
  const d = parse(z.object({ to: z.enum(SHIPMENT.map((s) => s[0])), note: z.string().trim().max(300).default('') }), req.body);
  let o = await load(req);
  if (!o.shipment?.courier) throw bad('Make the parcel first.');
  if (['cancelled', 'refunded'].includes(o.status)) throw bad('This order is closed.');
  // Moving parcels also moves the order
  const target = { picked: 'shipped', transit: 'shipped', out: 'shipped', delivered: 'delivered' }[d.to];
  if (target) checkMove({ ...o.toObject(), status: o.status === target ? 'ready' : o.status }, target, req.can);
  o = await Order.findOneAndUpdate(
    { _id: o._id },
    { $set: { 'shipment.status': d.to }, $push: { 'shipment.history': { status: d.to, by: req.staff.name, note: d.note, at: new Date() } } },
    { returnDocument: 'after' },
  ).select('+accessKey');
  if (target && o.status !== target && !(target === 'shipped' && o.status === 'delivered')) o = await setStatus(o, target, { by: req.staff.name });
  if (['out', 'failed'].includes(d.to)) await notify(d.to, o, { why: d.note, by: req.staff.name });
  record(req, `Parcel: ${Object.fromEntries(SHIPMENT)[d.to]}`, o.number);
  await answer(req, res, o);
});

r.post('/:number/notes', need('notes'), async (req, res) => {
  const d = parse(z.object({ text: z.string().trim().min(1, 'Write something').max(2000) }), req.body);
  const o = await load(req);
  o.notes.push({ text: d.text, by: req.staff.name });
  await o.save();
  await answer(req, res, o);
});
r.put('/:number/team', need('team'), async (req, res) => {
  const d = parse(z.object({ team: z.string().max(40) }), req.body);
  const o = await load(req);
  o.team = d.team;
  await o.save();
  record(req, 'Gave to team', o.number, d);
  await answer(req, res, o);
});
r.put('/:number/address', need('contact'), async (req, res) => {
  if (!req.can('stage')) throw denied();
  const { addressSchema } = await import('../schemas.js');
  const d = parse(addressSchema, req.body);
  const o = await load(req);
  if (['shipped', 'delivered', 'cancelled', 'refunded'].includes(o.status)) throw bad('The parcel has left, the address cannot change now.');
  if (o.invoice?.number && d.state !== o.shipTo.state) throw bad('The invoice is made. A move to another state would change its GST.');
  Object.assign(o.shipTo, d);
  await o.save();
  record(req, 'Changed the address', o.number);
  await answer(req, res, o);
});
r.post('/:number/invoice', need('invoice'), async (req, res) => {
  const o = await load(req);
  if (!['paid', 'partly-refunded'].includes(o.payment.status) && o.payment.method !== 'cod') throw bad('Make the invoice after the payment.');
  if (o.status === 'cancelled') throw bad('This order is cancelled.');
  const next = await makeInvoice(o);
  record(req, 'Made an invoice', o.number, { invoice: next.invoice.number });
  await answer(req, res, next);
});
r.post('/:number/message', need('msg'), async (req, res) => {
  const d = parse(z.object({ subject: z.string().trim().min(2, 'Enter a subject').max(200), body: z.string().trim().min(2, 'Write a message').max(5000) }), req.body);
  const o = await load(req);
  const result = await sendMail({ to: o.customer.email, subject: fill(d.subject, o), body: fill(d.body, o) });
  await Outbox.create({ order: o._id, number: o.number, event: 'hand', to: o.customer.email, subject: fill(d.subject, o), body: withoutKeys(fill(d.body, o)), by: req.staff.name, ...result });
  await answer(req, res, o);
});
r.post('/:number/returns/:id', need('return'), async (req, res) => {
  const d = parse(z.object({ to: z.enum(RETURN.map((x) => x[0])), note: z.string().trim().max(500).default('') }), req.body);
  const o = await load(req);
  const x = o.returns.id(text(req.params.id));
  if (!x) throw missing('This request');
  if (['refunded', 'replaced', 'declined'].includes(x.status)) throw conflict('This request is closed.');
  if (d.to === 'refunded' && !o.payment.refunds.some((p) => p.status === 'done')) throw bad('Pay the money back first, with the refund button.');
  x.status = d.to;
  x.history.push({ status: d.to, by: req.staff.name, note: d.note });
  await o.save();
  if (d.to === 'approved') await notify('returnok', o, { by: req.staff.name });
  record(req, `Return: ${Object.fromEntries(RETURN)[d.to]}`, o.number);
  await answer(req, res, o);
});

export default r;
export { redact, late };
