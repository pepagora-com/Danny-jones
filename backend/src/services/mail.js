import nodemailer from 'nodemailer';
import { config } from '../config.js';
import { MessageTemplate, Outbox } from '../models/index.js';
import { money } from '../lib/util.js';

const transport = config.mail.host
  ? nodemailer.createTransport({
      host: config.mail.host,
      port: config.mail.port,
      secure: config.mail.port === 465,
      auth: config.mail.user ? { user: config.mail.user, pass: config.mail.pass } : undefined,
    })
  : null;

const escape = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const html = (body) =>
  `<div style="font:16px/1.6 Arial,sans-serif;color:#171717;max-width:560px">${escape(body)
    .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#171717">$1</a>')
    .replace(/\n/g, '<br>')}<p style="color:#6b7280;font-size:14px;margin-top:32px">Danny &amp; Jones, Chennai</p></div>`;

export async function sendMail({ to, subject, body }) {
  if (!transport) return { status: 'logged' };
  try {
    await transport.sendMail({ from: config.mail.from, to, subject, text: body, html: html(body) });
    return { status: 'sent' };
  } catch (e) {
    console.error('mail', e.message);
    return { status: 'failed', error: e.message.slice(0, 300) };
  }
}

export const orderLink = (order, key) => `${config.siteUrl}/order/${order.number}${key ? `?key=${key}` : ''}`;

export function fill(text, order, extra = {}) {
  const values = {
    order: order.number,
    name: (order.customer?.name || '').split(' ')[0],
    shoes: order.items.map((i) => `${i.name}${i.option ? ', ' + i.option : ''}`).join('; '),
    total: money(order.totals.total),
    courier: order.shipment?.courier || '',
    tracking: order.shipment?.tracking || '',
    link: orderLink(order, extra.key || order.accessKey),
    why: extra.why || '',
    amount: extra.amount != null ? money(extra.amount) : '',
  };
  return String(text || '').replace(/\{(\w+)\}/g, (all, k) => values[k] ?? all).replace(/ {2,}/g, ' ').trim();
}

/** Tell the customer about an event. A mail problem never stops an order. */
export async function notify(event, order, extra = {}) {
  try {
    const t = await MessageTemplate.findOne({ key: event }).lean();
    if (!t || !t.active || !order.customer?.email) return;
    const subject = extra.subject || fill(t.subject, order, extra);
    const body = extra.body || fill(t.body, order, extra);
    const result = await sendMail({ to: order.customer.email, subject, body });
    await Outbox.create({
      order: order._id, number: order.number, event, to: order.customer.email, subject,
      // The private link must not be readable by staff in the log
      body: body.replace(/\?key=[a-f0-9]+/g, ''), by: extra.by || 'System', ...result,
    });
  } catch (e) {
    console.error('notify', event, e.message);
  }
}
