import { Order } from '../models/index.js';
import { webhookSignatureOk } from '../services/razorpay.js';
import { markPaid, paymentFailed } from '../services/orders.js';

/** Razorpay calls this even when the customer closes the page after paying. */
export async function razorpayWebhook(req, res) {
  if (!webhookSignatureOk(req.body, req.get('x-razorpay-signature'))) return res.status(400).json({ error: 'signature' });
  const event = JSON.parse(req.body.toString('utf8'));
  const p = event.payload?.payment?.entity;
  if (p?.order_id && ['payment.captured', 'order.paid'].includes(event.event)) {
    const o = await Order.findOne({ 'payment.gatewayOrderId': p.order_id });
    if (o && p.amount === Math.round(o.totals.total * 100)) await markPaid(o._id, { paymentId: p.id, method: 'razorpay' });
  } else if (event.event === 'payment.failed' && p?.order_id) await paymentFailed(p.order_id, p.id, p.error_description);
  res.json({ ok: true });
}
