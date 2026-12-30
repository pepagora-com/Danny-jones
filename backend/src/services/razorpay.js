import crypto from 'node:crypto';
import { config } from '../config.js';
import { HttpError } from '../lib/errors.js';
import { safeEqual } from '../lib/util.js';

const { keyId, keySecret, webhookSecret } = config.razorpay;
export const razorpayReady = () => !!(keyId && keySecret);

/** `definite` on an error means that Razorpay has clearly refused; anything else may still have happened. */
async function call(path, body, method = 'POST', headers = {}) {
  const res = await fetch('https://api.razorpay.com/v1' + path, {
    method,
    headers: {
      ...headers,
      'content-type': 'application/json',
      authorization: 'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64'),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  }).catch(() => {
    throw new HttpError(502, 'The payment service did not answer. Try again in a minute.');
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const e = new HttpError(502, data?.error?.description || 'The payment service refused the request.');
    e.definite = res.status >= 400 && res.status < 500 && ![408, 409, 429].includes(res.status);
    throw e;
  }
  if (!data) throw new HttpError(502, 'The payment service gave no clear answer.');
  return data;
}

export const createGatewayOrder = (order) =>
  call('/orders', { amount: Math.round(order.totals.total * 100), currency: 'INR', receipt: order.number, notes: { order: order.number } });
export const fetchPayment = (id) => call(`/payments/${encodeURIComponent(id)}`, null, 'GET');
export const orderPayments = async (id) => (await call(`/orders/${encodeURIComponent(id)}/payments`, null, 'GET')).items || [];
/** The same key never pays twice, however often it is sent. The body must stay the same too. */
export const refundPayment = (id, amount, number, key) =>
  call(`/payments/${encodeURIComponent(id)}/refund`, { amount: Math.round(amount * 100), notes: { order: number, refund: key } }, 'POST', { 'X-Refund-Idempotency': key });
export const paymentRefunds = async (id) => (await call(`/payments/${encodeURIComponent(id)}/refunds?count=100`, null, 'GET')).items || [];

const hmac = (text, secret) => crypto.createHmac('sha256', secret).update(text).digest('hex');
export const checkoutSignatureOk = (orderId, paymentId, signature) =>
  razorpayReady() && safeEqual(hmac(`${orderId}|${paymentId}`, keySecret), signature || '');
export const webhookSignatureOk = (raw, signature) => !!webhookSecret && safeEqual(hmac(raw, webhookSecret), signature || '');
