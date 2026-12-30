import crypto from 'node:crypto';
import { config } from '../config.js';
import { HttpError } from '../lib/errors.js';
import { safeEqual } from '../lib/util.js';

const { keyId, keySecret, webhookSecret } = config.razorpay;
export const razorpayReady = () => !!(keyId && keySecret);

async function call(path, body, method = 'POST') {
  const res = await fetch('https://api.razorpay.com/v1' + path, {
    method,
    headers: {
      'content-type': 'application/json',
      authorization: 'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64'),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  }).catch(() => {
    throw new HttpError(502, 'The payment service did not answer. Try again in a minute.');
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new HttpError(502, data?.error?.description || 'The payment service refused the request.');
  return data;
}

export const createGatewayOrder = (order) =>
  call('/orders', { amount: Math.round(order.totals.total * 100), currency: 'INR', receipt: order.number, notes: { order: order.number } });
export const fetchPayment = (id) => call(`/payments/${encodeURIComponent(id)}`, null, 'GET');
export const refundPayment = (id, amount, number) =>
  call(`/payments/${encodeURIComponent(id)}/refund`, { amount: Math.round(amount * 100), notes: { order: number } });

const hmac = (text, secret) => crypto.createHmac('sha256', secret).update(text).digest('hex');
export const checkoutSignatureOk = (orderId, paymentId, signature) =>
  razorpayReady() && safeEqual(hmac(`${orderId}|${paymentId}`, keySecret), signature || '');
export const webhookSignatureOk = (raw, signature) => !!webhookSecret && safeEqual(hmac(raw, webhookSecret), signature || '');
