'use client';
import { api } from '@/lib/client';

let script;
const loadRazorpay = () =>
  (script ||= new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = ok;
    s.onerror = () => { script = null; s.remove(); no(new Error('The payment window did not load. Check your connection and try again.')); };
    document.head.append(s);
  }));

/** Open Razorpay for an order. Resolves when the payment is verified, or with null when the window was closed. */
export async function payOnline(number, key) {
  const q = key ? `?key=${key}` : '';
  const [o] = await Promise.all([api(`/orders/${number}/pay${q}`, { method: 'POST' }), loadRazorpay()]);
  return new Promise((ok, no) => {
    const window_ = new window.Razorpay({
      key: o.keyId, order_id: o.gatewayOrderId, amount: o.amount, currency: o.currency, name: 'Danny & Jones', description: `Order ${number}`, image: '/icon-192.png',
      prefill: { name: o.customer.name, email: o.customer.email, contact: `+91${o.customer.phone}` }, theme: { color: '#171717' },
      handler: (r) => api(`/orders/${number}/verify${q}`, { body: { paymentId: r.razorpay_payment_id, signature: r.razorpay_signature } }).then((x) => ok(x.order), no),
      modal: { ondismiss: () => ok(null) },
    });
    window_.open();
  });
}
