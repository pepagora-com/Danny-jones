import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { FLOW, RETURN, RETURN_REASONS, SHIPMENT, STATUS_NAME } from '../lib/constants.js';
import { bad, missing, parse, HttpError } from '../lib/errors.js';
import { text, addDays } from '../lib/util.js';
import { visitorOf } from '../lib/guard.js';
import { CHANGE, find, grant, linkOk, OPEN, own, sendCode, STATE, useCode } from '../services/access.js';
import { quote } from '../services/pricing.js';
import { placeOrder, confirmGatewayPayment, markPaid, setStatus } from '../services/orders.js';
import { checkoutSignatureOk, createGatewayOrder, razorpayReady } from '../services/razorpay.js';
import { notify } from '../services/mail.js';
import { receive, savePicture } from '../services/uploads.js';
import { shop } from '../services/settings.js';
import { orderSchema, quoteSchema } from './schemas.js';

const r = Router();
const shipName = Object.fromEntries(SHIPMENT);
const returnName = Object.fromEntries(RETURN);

/** The order as its customer sees it: no staff names, no internal notes. Without the link or a code only its state. */
export function publicOrder(o, access = CHANGE) {
  const open = access >= OPEN;
  const at = FLOW.findIndex((s) => s[0] === o.status);
  const paid = ['paid', 'partly-refunded'].includes(o.payment.status);
  return {
    number: o.number, at: o.createdAt, status: o.status, statusName: STATUS_NAME[o.status], eta: o.eta,
    steps: FLOW.filter((s) => !(s[0] === 'paid' && o.payment.method === 'cod')).map(([key, name]) => {
      const h = [...o.history].reverse().find((x) => x.status === key);
      return { key, name, done: at >= 0 ? FLOW.findIndex((s) => s[0] === key) <= at : !!h, at: h?.at };
    }),
    items: o.items.map((i) => ({ id: i._id, slug: i.slug, kind: i.kind, name: i.name, option: i.option, sizeText: i.sizeText, qty: i.qty, unitPrice: i.unitPrice, lineTotal: i.lineTotal, breakdown: i.breakdown, image: i.image, ...(open ? { note: i.note } : {}) })),
    totals: o.totals, coupon: o.coupon?.code ? { code: o.coupon.code, off: o.coupon.off } : null, delivery: o.delivery, ...(open ? { customer: o.customer, shipTo: o.shipTo } : {}), access,
    payment: { method: o.payment.method, status: o.payment.status, refunded: o.payment.refunds.filter((r) => r.status === 'done').reduce((t, r) => t + r.amount, 0), canPay: open && o.status === 'received' && !paid && o.payment.method !== 'cod' },
    shipment: o.shipment?.courier ? { courier: o.shipment.courier, tracking: o.shipment.tracking, url: o.shipment.url, status: shipName[o.shipment.status], history: (o.shipment.history || []).map((h) => ({ name: shipName[h.status], at: h.at })) } : null,
    returns: (o.returns || []).map((x) => ({ kind: x.kind, reason: x.reason, status: returnName[x.status], at: x.at })),
    canCancel: ['received', 'paid'].includes(o.status),
    canReview: o.status === 'delivered',
  };
}

const show = async (req, need) => {
  const { o, level } = await own(req, need);
  return { order: publicOrder(o, level) };
};

r.post('/quote', async (req, res) => {
  const q = await quote(parse(quoteSchema, req.body));
  res.json({ ...q, lines: q.lines.map(({ design, product, ownRate, hsn, ...l }) => l) });
});

r.post('/', async (req, res) => {
  const d = parse(orderSchema, req.body);
  const { settings } = await shop();
  if (d.payment === 'razorpay' && !razorpayReady()) throw bad('Online payment is not available right now.');
  if (d.payment === 'test' && !config.allowTestPayments) throw bad('Test payments are switched off.');
  if (d.payment === 'cod' && !settings.payments?.cod) throw bad('Cash on delivery is not available.');
  if (d.payment === 'cod' && settings.payments.codMax) {
    const q = await quote({ ...d, state: d.shipTo.state });
    if (q.totals.total > settings.payments.codMax) throw bad(`Cash on delivery is possible up to ₹${settings.payments.codMax.toLocaleString('en-IN')}.`);
  }
  const o = await placeOrder(d, req.customer, visitorOf(req));
  grant(req, res, o, CHANGE);
  res.status(201).json({ number: o.number, total: o.totals.total, payment: o.payment.method });
});

/** Look an order up by number and the email or mobile it was placed with. Shows its state only. */
r.post('/track', async (req, res) => {
  const d = parse(z.object({ number: z.string().trim().max(40), contact: z.string().trim().max(200) }), req.body);
  const o = await find(d.number);
  const phone = d.contact.replace(/\D/g, '').slice(-10);
  const ok = o && (o.customer.email === d.contact.toLowerCase() || (phone.length === 10 && o.customer.phone === phone));
  if (!ok) throw new HttpError(404, 'No order matches this number and contact.');
  grant(req, res, o, STATE);
  res.json({ number: o.number });
});

/** The link in an email carries a key. The browser trades it for a cookie, so it does not stay in the address. */
r.post('/:number/open', async (req, res) => {
  const o = await find(req.params.number);
  if (!o || !linkOk(o, text(req.body?.key))) throw missing('This order');
  grant(req, res, o, OPEN);
  res.json({ ok: true });
});
r.post('/:number/code', async (req, res) => {
  const { o } = await own(req);
  await sendCode(o);
  res.json({ ok: true });
});
r.post('/:number/confirm', async (req, res) => {
  const { o } = await own(req);
  const d = parse(z.object({ code: z.string().trim().regex(/^\d{6}$/, 'The code has 6 digits') }), req.body);
  await useCode(o, d.code);
  res.json({ order: publicOrder(o, grant(req, res, o, CHANGE)) });
});

r.get('/:number', async (req, res) => res.json(await show(req)));

r.post('/:number/pay', async (req, res) => {
  const { o } = await own(req, OPEN);
  if (!publicOrder(o).payment.canPay) throw bad('This order is not waiting for a payment.');
  if (!razorpayReady()) throw bad('Online payment is not available right now.');
  if (!o.payment.gatewayOrderId) {
    const g = await createGatewayOrder(o);
    o.payment.gatewayOrderId = g.id;
    o.payment.method = 'razorpay';
    await o.save();
  }
  res.json({ keyId: config.razorpay.keyId, gatewayOrderId: o.payment.gatewayOrderId, amount: Math.round(o.totals.total * 100), currency: 'INR', number: o.number, customer: o.customer });
});

r.post('/:number/verify', async (req, res) => {
  const { o } = await own(req, OPEN);
  const d = parse(z.object({ paymentId: z.string().max(60), signature: z.string().max(200) }), req.body);
  if (!checkoutSignatureOk(o.payment.gatewayOrderId, d.paymentId, d.signature)) throw bad('The payment could not be verified.');
  if (o.payment.status === 'pending') await confirmGatewayPayment(o, d.paymentId);
  res.json(await show(req));
});

r.post('/:number/test-payment', async (req, res) => {
  if (!config.allowTestPayments) throw missing('This page');
  const { o } = await own(req, OPEN);
  if (!publicOrder(o).payment.canPay) throw bad('This order is not waiting for a payment.');
  await markPaid(o._id, { reference: 'TEST', method: 'test', by: 'Test payment' });
  res.json(await show(req));
});

r.post('/:number/cancel', async (req, res) => {
  const { o } = await own(req, CHANGE);
  if (!['received', 'paid'].includes(o.status)) throw bad('We have already started on this order. Please call us.');
  await setStatus(o, 'cancelled', { by: 'Customer', note: text(req.body?.reason, 300), why: '', limit: true });
  res.json(await show(req));
});

r.post('/:number/returns', async (req, res) => {
  const { o } = await own(req, CHANGE);
  const { settings } = await shop();
  const d = parse(z.object({ kind: z.enum(['return', 'exchange', 'repair']), reason: z.enum(RETURN_REASONS, 'Choose a reason'), text: z.string().trim().max(1000).default('') }), req.body);
  const done = o.history.filter((h) => h.status === 'delivered').pop();
  if (!settings.returns?.on || o.status !== 'delivered' || !done) throw bad('A return can be asked for after delivery.');
  if (addDays(done.at, settings.returns.days) < new Date()) throw bad(`The ${settings.returns.days} days for returns are over. Please call us, we still try to help.`);
  if (o.returns.some((x) => !['refunded', 'replaced', 'declined'].includes(x.status))) throw bad('There is already an open request for this order.');
  o.returns.push({ ...d, items: o.items.map((i) => ({ item: i._id, qty: i.qty })), history: [{ status: 'asked', by: 'Customer' }] });
  await o.save();
  await notify('return', o, { limit: true });
  res.status(201).json({ order: publicOrder(o) });
});

/* Pictures customers put on a shoe, and previews of their design */
const upload = (folder, size) => async (req, res) => {
  await new Promise((ok, no) => receive(req, res, (e) => (e ? no(bad(e.code === 'LIMIT_FILE_SIZE' ? 'This picture is over 12 MB.' : 'The picture could not be read.')) : ok())));
  res.status(201).json(await savePicture(req.file, folder, size));
};
export const uploads = Router();
uploads.post('/artwork', upload('artwork', 1024));
uploads.post('/previews', upload('previews', 1000));

export default r;
