import { Order, Stock, Coupon, nextNumber } from '../models/index.js';
import { FLOW, STATUSES, STATUS_NAME } from '../lib/constants.js';
import { bad, conflict, denied, HttpError } from '../lib/errors.js';
import { token } from '../lib/util.js';
import { quote } from './pricing.js';
import { notify } from './mail.js';
import { shop } from './settings.js';
import { fetchPayment, refundPayment, razorpayReady } from './razorpay.js';

const index = Object.fromEntries(FLOW.map((s, i) => [s[0], i]));
const PRODUCTION = ['approved', 'queued', 'making', 'quality', 'packing', 'ready'];

/* ---------------- Stock ---------------- */

const shelfOf = (i) => ({ product: i.product, look: i.kind === 'standard' ? 0 : i.look, size: i.size });
const giveBack = (items) =>
  Promise.all(items.map((i) => Stock.updateOne(shelfOf(i), { $inc: { qty: i.fromStock } }, { upsert: true })));

/** Take pairs from the shelf one line at a time; undo everything if one is gone. */
async function takeStock(items) {
  const taken = [];
  for (const i of items.filter((x) => x.fromStock)) {
    const r = await Stock.updateOne({ ...shelfOf(i), qty: { $gte: i.fromStock } }, { $inc: { qty: -i.fromStock } });
    if (r.modifiedCount) taken.push(i);
    else if (i.kind === 'standard') {
      await giveBack(taken);
      throw conflict(`${i.name} has just sold out.`);
    } else i.fromStock = 0; // someone was faster: this pair is made to order instead
  }
  return taken;
}

/** Give stock and coupon back, once, however often an order is cancelled. */
export async function release(order) {
  const first = await Order.updateOne({ _id: order._id, released: { $ne: 'stock' } }, { $addToSet: { released: 'stock' } });
  if (first.modifiedCount) {
    await giveBack(order.items.filter((i) => i.fromStock));
    if (order.coupon?.code) await Coupon.updateOne({ code: order.coupon.code, used: { $gt: 0 } }, { $inc: { used: -1 } });
  }
}

/* ---------------- Placing ---------------- */

export async function placeOrder(input, customer) {
  const again = await Order.findOne({ idempotencyKey: input.idempotencyKey }).select('+accessKey');
  if (again) return again;

  const { settings } = await shop();
  const q = await quote({ ...input, state: input.shipTo.state }, { strict: true });
  if (input.expectedTotal != null && Math.abs(input.expectedTotal - q.totals.total) > 0.5)
    throw new HttpError(409, 'A price has changed since you opened this page. Please check the new total.', { total: q.totals.total });
  const items = q.lines.map(({ key, ownRate, problem, ...line }) => line);

  let couponTaken = false;
  if (q.coupon?.code) {
    const r = await Coupon.updateOne(
      { code: q.coupon.code, active: true, $or: [{ limit: null }, { limit: 0 }, { $expr: { $lt: ['$used', '$limit'] } }] },
      { $inc: { used: 1 } },
    );
    if (!r.modifiedCount) throw bad('This code has been used up.', { coupon: 'This code has been used up.' });
    couponTaken = true;
  }
  const undoCoupon = () => couponTaken && Coupon.updateOne({ code: q.coupon.code }, { $inc: { used: -1 } });

  let taken = [];
  try {
    taken = await takeStock(items);
    const number = `${settings.invoice?.prefix || 'DJ'}-${await nextNumber('order', 1001)}`;
    const order = await Order.create({
      number,
      idempotencyKey: input.idempotencyKey,
      accessKey: token(16),
      customerId: customer?._id,
      customer: input.customer,
      shipTo: { ...input.shipTo, name: input.shipTo.name || input.customer.name, phone: input.shipTo.phone || input.customer.phone },
      billTo: input.billTo || undefined,
      items,
      totals: q.totals,
      coupon: q.coupon?.code ? { code: q.coupon.code, off: q.coupon.off } : undefined,
      delivery: q.delivery,
      eta: q.eta,
      status: 'received',
      history: [{ status: 'received', by: 'Customer' }],
      team: teamFor(items),
      payment: { method: input.payment, status: 'pending', amount: q.totals.total },
    });
    // With online payment the confirmation goes out when the money is in
    if (input.payment === 'cod') await notify('placed', order);
    return order;
  } catch (e) {
    await Promise.all([giveBack(taken), undoCoupon()]);
    // Two clicks at the same moment: the first one made the order
    if (e.code === 11000 && e.keyPattern?.idempotencyKey)
      return Order.findOne({ idempotencyKey: input.idempotencyKey }).select('+accessKey');
    throw e;
  }
}

const teamFor = (items) => ({ dress: 't1', boots: 't2', sneakers: 't3', slippers: 't3', sport: 't3', belts: 't5' })[items[0]?.type] || 't4';

/* ---------------- Payment ---------------- */

/** Mark an order as paid. Safe to call twice: checkout and webhook both do. */
export async function markPaid(id, { reference, paymentId, method, by = 'Payment service', note }) {
  const now = new Date();
  const order = await Order.findOneAndUpdate(
    { _id: id, 'payment.status': { $in: ['pending', 'failed'] } },
    {
      $set: {
        'payment.status': 'paid',
        'payment.paidAt': now,
        'payment.reference': reference || paymentId,
        ...(paymentId ? { 'payment.gatewayPaymentId': paymentId } : {}),
        ...(method ? { 'payment.method': method } : {}),
      },
      $push: { 'payment.attempts': { at: now, ok: true, reference: reference || paymentId, note } },
    },
    { returnDocument: 'after' },
  ).select('+accessKey');
  if (!order) return null;
  const moved = await Order.findOneAndUpdate(
    { _id: id, status: 'received' },
    { $set: { status: 'paid' }, $push: { history: { status: 'paid', by, note, at: now } } },
    { returnDocument: 'after' },
  ).select('+accessKey');
  if (order.status === 'cancelled') {
    // Money arrived for an order that was cancelled in the meantime
    await Order.updateOne({ _id: id }, { $push: { notes: { by: 'System', text: 'A payment arrived after this order was cancelled. Refund it.' } } });
    return order;
  }
  await notify('paid', moved || order);
  return moved || order;
}

export async function paymentFailed(gatewayOrderId, reference, note) {
  await Order.updateOne(
    { 'payment.gatewayOrderId': gatewayOrderId, 'payment.status': 'pending', 'payment.attempts.reference': { $ne: reference } },
    { $push: { 'payment.attempts': { at: new Date(), ok: false, reference, note } } },
  );
}

/** The amount Razorpay took must be the amount of the order. */
export async function confirmGatewayPayment(order, paymentId) {
  const p = await fetchPayment(paymentId);
  if (p.order_id !== order.payment.gatewayOrderId || p.amount !== Math.round(order.totals.total * 100) || p.currency !== 'INR')
    throw bad('This payment does not belong to the order.');
  if (p.status !== 'captured') throw new HttpError(202, 'The payment is being checked. We email you as soon as it is confirmed.');
  return markPaid(order._id, { paymentId, method: 'razorpay' });
}

export async function refund(order, { amount, reason, reference, by }) {
  const left = Math.round((order.payment.amount - order.payment.refunded) * 100) / 100;
  if (!['paid', 'partly-refunded'].includes(order.payment.status)) throw bad('There is no payment to give back.');
  if (!(amount > 0) || amount > left) throw bad(`Enter an amount up to ₹${left}.`, { amount: `Up to ₹${left}` });
  const status = amount === left ? 'refunded' : 'partly-refunded';
  // Reserve the amount first, so two clicks cannot pay back twice
  const before = order.payment.refunded;
  const held = await Order.updateOne(
    { _id: order._id, 'payment.refunded': before },
    { $inc: { 'payment.refunded': amount }, $set: { 'payment.status': status } },
  );
  if (!held.modifiedCount) throw conflict('Someone else has just changed this payment. Load the order again.');
  let ref = reference;
  try {
    if (order.payment.method === 'razorpay' && order.payment.gatewayPaymentId && razorpayReady())
      ref = (await refundPayment(order.payment.gatewayPaymentId, amount, order.number)).id;
  } catch (e) {
    await Order.updateOne({ _id: order._id }, { $inc: { 'payment.refunded': -amount }, $set: { 'payment.status': order.payment.status } });
    throw e;
  }
  const done = await Order.findByIdAndUpdate(
    order._id,
    { $push: { 'payment.refunds': { at: new Date(), amount, reason, reference: ref, by, status: 'done' } } },
    { returnDocument: 'after' },
  ).select('+accessKey');
  if (status === 'refunded' && ['cancelled', 'delivered'].includes(done.status)) await setStatus(done, 'refunded', { by, silent: true });
  await notify('refund', done, { amount, by });
  return done;
}

/* ---------------- Stages ---------------- */

export function checkMove(order, to, can) {
  if (!STATUSES.includes(to)) throw bad('Unknown stage.');
  if (order.status === to) throw bad('The order is already at this stage.');
  if (order.status === 'refunded') throw bad('This order is closed.');
  if (to === 'refunded') throw bad('Use the refund button: it records the payment too.');
  if (to === 'cancelled') {
    if (!can('cancel')) throw denied();
    if (['shipped', 'delivered'].includes(order.status)) throw bad('The parcel has left. Handle it as a return.');
    return;
  }
  if (order.status === 'cancelled') throw bad('A cancelled order cannot be opened again: its stock has gone back.');
  const paid = ['paid', 'partly-refunded'].includes(order.payment.status);
  if (to === 'paid' && !paid) throw bad('Record the payment first.');
  if (index[to] > index.paid && !paid && order.payment.method !== 'cod') throw bad('This order is not paid yet.');
  if (['shipped', 'delivered'].includes(to) && !can('send') && !can('stage')) throw denied();
  if (['shipped', 'delivered'].includes(to) && !order.shipment?.courier) throw bad('Make the parcel first.');
  if (PRODUCTION.includes(to) && !can('make') && !can('stage')) throw denied();
  if (['received', 'paid'].includes(to) && !can('stage')) throw denied();
}

export async function setStatus(order, to, { by, note, silent } = {}) {
  const set = { status: to };
  if (to === 'delivered' && order.payment.method === 'cod' && order.payment.status === 'pending') {
    set['payment.status'] = 'paid';
    set['payment.paidAt'] = new Date();
    set['payment.reference'] = 'Paid on delivery';
  }
  const next = await Order.findOneAndUpdate(
    { _id: order._id, status: order.status },
    { $set: set, $push: { history: { status: to, by, note, at: new Date() } } },
    { returnDocument: 'after' },
  ).select('+accessKey');
  if (!next) throw conflict('Someone else has just moved this order. Load it again.');
  if (to === 'cancelled') await release(next);
  if (!silent) await notify(to, next, { why: note, by });
  return next;
}

export async function makeInvoice(order) {
  if (order.invoice?.number) return order;
  const { settings } = await shop();
  const now = new Date(Date.now() + 5.5 * 36e5); // Indian financial year, April to March
  const y = now.getUTCMonth() >= 3 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
  const year = `${String(y).slice(2)}-${String(y + 1).slice(2)}`;
  // Hold the order first: an invoice number may not be skipped or used twice
  const held = await Order.findOneAndUpdate(
    { _id: order._id, 'invoice.date': null },
    { $set: { 'invoice.date': new Date() } },
    { returnDocument: 'after' },
  );
  if (!held) return Order.findById(order._id);
  const seq = await nextNumber(`invoice:${year}`, settings.invoice?.start || 1);
  const number = `${settings.invoice?.prefix || 'DJ'}/${year}/${String(seq).padStart(4, '0')}`;
  return Order.findByIdAndUpdate(order._id, { $set: { 'invoice.number': number } }, { returnDocument: 'after' });
}

/** Online orders that were never paid give their stock back after a day. */
export async function expireUnpaid(hours = 24) {
  const old = await Order.find({
    status: 'received',
    'payment.method': { $in: ['razorpay', 'test'] },
    'payment.status': 'pending',
    createdAt: { $lt: new Date(Date.now() - hours * 36e5) },
  }).limit(100);
  for (const o of old)
    await setStatus(o, 'cancelled', { by: 'System', note: 'The payment was not made within a day.', silent: true }).catch(() => {});
  return old.length;
}

export { STATUS_NAME };
