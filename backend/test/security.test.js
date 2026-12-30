import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import mongoose from 'mongoose';

/* A mail server that only listens */
const mails = [];
const sockets = [];
const smtp = net.createServer((s) => {
  sockets.push(s);
  let data = null;
  let rest = '';
  s.write('220 test\r\n');
  s.on('error', () => {});
  s.on('data', (d) => {
    rest += d;
    for (let i; (i = rest.indexOf('\r\n')) >= 0; ) {
      const line = rest.slice(0, i);
      rest = rest.slice(i + 2);
      if (data) {
        if (line === '.') {
          mails.push(data.join('\n'));
          data = null;
          s.write('250 ok\r\n');
        } else data.push(line);
      } else if (line === 'DATA') {
        data = [];
        s.write('354 go\r\n');
      } else if (line === 'QUIT') s.end('221 bye\r\n');
      else s.write('250 ok\r\n');
    }
  });
});
await new Promise((ok) => smtp.listen(0, '127.0.0.1', ok));
const plain = (m) => m.replace(/=\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
const lastMail = (to) => plain(mails.filter((m) => m.includes(`To: ${to}`)).at(-1) || '');
const mailTo = async (to, words) => {
  for (let i = 0; i < 100; i++) {
    if (lastMail(to).includes(words)) return lastMail(to);
    await new Promise((ok) => setTimeout(ok, 20));
  }
  assert.fail(`no mail "${words}" to ${to}`);
};

const uploads = fs.mkdtempSync('/tmp/dj-security-');
Object.assign(process.env, {
  NODE_ENV: 'test', SITE_URL: 'http://localhost:3000', ALLOW_TEST_PAYMENTS: 'true', FRONTEND_URL: 'http://127.0.0.1:9', STAFF_TWO_STEP: 'true',
  MONGO_URL: `${process.env.TEST_MONGO_URL || 'mongodb://127.0.0.1:27017/danny_jones_test'}_security`,
  ADMIN_EMAIL: 'boss@example.com', ADMIN_PASSWORD: 'first-password', UPLOAD_DIR: uploads,
  RAZORPAY_KEY_ID: 'k', RAZORPAY_KEY_SECRET: 's', SMTP_HOST: '127.0.0.1', SMTP_PORT: String(smtp.address().port), SMTP_USER: '', SMTP_PASS: '',
});
console.error = () => {};
const { connect } = await import('../src/db.js');
const { createApp } = await import('../src/app.js');
const { seed } = await import('../seed/seed.js');
const M = await import('../src/models/index.js');
const { expireUnpaid, settleRefunds } = await import('../src/services/orders.js');
const { cleanUp } = await import('../src/services/cleanup.js');
const { codeAt, stepAt } = await import('../src/lib/totp.js');

/* Razorpay, played by this file */
const pay = { mode: 'ok', refunds: new Map(), sent: 0, tries: [] };
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, o = {}) => {
  if (!String(url).startsWith('https://api.razorpay.com')) return realFetch(url, o);
  const answer = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
  if (/\/orders\/[^/]+\/payments/.test(url)) return answer({ items: pay.tries });
  if (/\/refunds/.test(url)) return pay.mode === 'down' ? answer({}, 500) : answer({ items: [...pay.refunds.values()] });
  if (/\/refund$/.test(url)) {
    if (pay.mode === 'refuse') return answer({ error: { description: 'Not enough balance' } }, 400);
    const key = new Headers(o.headers).get('x-refund-idempotency');
    if (!pay.refunds.has(key)) {
      pay.refunds.set(key, { id: `rfnd_${pay.refunds.size + 1}`, notes: JSON.parse(o.body).notes });
      pay.sent += JSON.parse(o.body).amount;
    }
    if (pay.mode === 'lost') throw new Error('timeout');
    return answer(pay.refunds.get(key));
  }
  return answer({ id: 'order_x', amount: 1, currency: 'INR' });
};

let base, server;
before(async () => {
  await connect(process.env.MONGO_URL);
  await mongoose.connection.dropDatabase();
  await seed();
  await Promise.all(Object.values(M).filter((m) => m?.init).map((m) => m.init()));
  server = createApp().listen(0);
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  server.close();
  server.closeAllConnections();
  smtp.close();
  sockets.forEach((x) => x.destroy());
  fs.rmSync(uploads, { recursive: true, force: true });
});

function client() {
  const f = async (method, url, body) => {
    const res = await realFetch(base + url, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), cookie: Object.entries(f.cookies).map((c) => c.join('=')).join('; ') }, body: body && JSON.stringify(body) });
    for (const c of res.headers.getSetCookie()) {
      const [k, v] = c.split(';')[0].split('=');
      if (v) f.cookies[k] = v;
      else delete f.cookies[k];
    }
    const text = await res.text();
    try {
      return { status: res.status, data: JSON.parse(text) };
    } catch {
      return { status: res.status, data: text };
    }
  };
  f.cookies = {};
  return f;
}
const unlimited = () => M.Throttle.deleteMany({});
let nobody = 0;
const address = { line1: '1 Test Street', city: 'Chennai', state: 'Tamil Nadu', pin: '600034' };
const SHOE = { product: 'swan-neck-oxford-shoes', look: 0, size: 9, width: 'D', qty: 1 };
const orderBody = (more = {}) => ({ items: [SHOE], idempotencyKey: crypto.randomUUID(), payment: 'test', shipTo: address, customer: { name: 'Asha Rao', email: `asha${++nobody}@example.com`, phone: '9876543210' }, ...more });
const makeOrder = async (c = client(), more) => {
  await M.Order.updateMany({}, { $unset: { visitor: 1 } });
  const body = orderBody(more);
  const r = await c('POST', '/orders', body);
  assert.equal(r.status, 201, JSON.stringify(r.data));
  return { number: r.data.number, email: body.customer.email, c };
};
const paidByRazorpay = async () => {
  const o = await makeOrder();
  await o.c('POST', `/orders/${o.number}/test-payment`);
  await M.Order.updateOne({ number: o.number }, { 'payment.method': 'razorpay', 'payment.gatewayPaymentId': `pay_${o.number}` });
  pay.refunds.clear();
  pay.sent = 0;
  pay.mode = 'ok';
  return o;
};
const saved = (number) => M.Order.findOne({ number }).lean();

/** Sign in for the first time: own password, then the authenticator app. */
async function newStaff(email, password, first) {
  const c = client();
  assert.equal((await c('POST', '/admin/login', { email, password: first })).status, 200);
  if (first !== password) assert.equal((await c('POST', '/admin/password', { current: first, password })).status, 200);
  const { data } = await c('POST', '/admin/two-step/start', { password });
  assert.match(data.qr, /^data:image\/png/);
  c.secret = data.secret.replace(/ /g, '');
  const done = await c('POST', '/admin/two-step/confirm', { code: codeAt(c.secret, stepAt()) });
  assert.equal(done.status, 200, JSON.stringify(done.data));
  c.recovery = done.data.recovery;
  return c;
}
let boss;

test('staff need a code from their authenticator app', async () => {
  const c = client();
  await c('POST', '/admin/login', { email: 'boss@example.com', password: 'first-password' });
  assert.equal((await c('GET', '/admin/orders')).status, 403, 'nothing opens before it is set up');
  assert.equal((await c('GET', '/admin/me')).data.me.needTwoStep, true);
  boss = await newStaff('boss@example.com', 'first-password', 'first-password');
  assert.equal((await boss('GET', '/admin/orders')).status, 200);
  assert.equal((await c('GET', '/admin/me')).status, 401, 'other devices are signed out');

  const login = (code, d = client()) => d('POST', '/admin/login', { email: 'boss@example.com', password: 'first-password', code });
  const d = client();
  assert.deepEqual((await login('', d)).data, { need: 'code' });
  assert.equal(d.cookies.dj_staff, undefined);
  assert.equal((await login('000000')).status, 401);
  assert.equal((await login(codeAt(boss.secret, stepAt()))).status, 401, 'a code works once');
  assert.equal((await login(codeAt(boss.secret, stepAt() + 1))).status, 200);
  assert.equal((await login(boss.recovery[0])).status, 200);
  assert.equal((await login(boss.recovery[0])).status, 401, 'a recovery code works once');
  const row = await M.Staff.findOne({ email: 'boss@example.com' }).select('+two').lean();
  assert.ok(!JSON.stringify(row).includes(boss.secret), 'the secret is stored encrypted');
  assert.ok(await M.Audit.exists({ action: 'Wrong sign-in code' }));
});

test('codes cannot be guessed', async () => {
  await unlimited();
  for (let i = 0; i < 11; i++) await client()('POST', '/admin/login', { email: 'boss@example.com', password: 'first-password', code: '000000' });
  await mailTo('boss@example.com', 'many wrong codes');
  assert.match((await client()('POST', '/admin/login', { email: 'boss@example.com', password: 'first-password', code: boss.recovery[1] })).data.error, /Too many/);
  await unlimited();
});

test('wrong passwords stop a stranger, not the owner', async () => {
  const c = client();
  for (let i = 0; i < 12; i++) await c('POST', '/admin/login', { email: 'boss@example.com', password: 'wrong' });
  const right = { email: 'boss@example.com', password: 'first-password' };
  assert.equal((await c('POST', '/admin/login', right)).status, 401);
  const known = client();
  known.cookies.dj_device_s = boss.cookies.dj_device_s;
  assert.deepEqual((await known('POST', '/admin/login', right)).data, { need: 'code' });
  await unlimited();
});

test('a cookie stops working after signing out', async () => {
  await M.Staff.updateOne({ email: 'boss@example.com' }, { $set: { 'two.last': 0 } });
  const c = client();
  await c('POST', '/admin/login', { email: 'boss@example.com', password: 'first-password', code: codeAt(boss.secret, stepAt()) });
  const copy = client();
  copy.cookies = { ...c.cookies };
  assert.equal((await copy('GET', '/admin/me')).status, 200);
  await c('POST', '/admin/logout');
  assert.equal((await copy('GET', '/admin/me')).status, 401);
  assert.equal((await boss('GET', '/admin/me')).status, 200, 'other sessions stay');
});

test('a second person agrees to large refunds', async () => {
  const o = await paidByRazorpay();
  await boss('POST', '/admin/staff', { name: 'Finance Person', email: 'money@example.com', role: 'order', password: 'given-first-1' });
  const money = await newStaff('money@example.com', 'chosen-by-me-1', 'given-first-1');
  const url = `/admin/orders/${o.number}`;
  assert.equal((await money('POST', `${url}/refund`, { amount: 1000, reason: 'Scratch' })).data.order.payment.refunded, 1000);
  const asked = await money('POST', `${url}/refund`, { amount: 21000, reason: 'Return' });
  assert.equal(asked.data.order.payment.refunded, 1000);
  assert.equal((await money('POST', `${url}/refund`, { amount: 21000, reason: 'Return' })).status, 409, 'one request at a time');
  const id = asked.data.order.refundRequests[0]._id;
  assert.equal((await money('POST', `${url}/refund-requests/${id}`, { ok: true })).status, 403, 'not the person who asked');
  assert.equal((await boss('GET', '/admin/reports/home')).data.refunds, 1);
  const rs = await Promise.all([1, 2].map(() => boss('POST', `${url}/refund-requests/${id}`, { ok: true })));
  assert.deepEqual(rs.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await saved(o.number)).payment.refunded, 22000);
  assert.equal(pay.sent, 2200000);
});

test('a lost answer never pays back twice', async () => {
  const o = await paidByRazorpay();
  pay.mode = 'lost';
  const r = await boss('POST', `/admin/orders/${o.number}/refund`, { amount: 1000, reason: 'Scratch' });
  assert.equal(r.status, 200);
  let x = await saved(o.number);
  assert.equal(x.payment.refunds[0].status, 'checking');
  assert.equal(x.payment.refunded, 1000, 'the amount stays reserved');
  assert.equal((await o.c('GET', `/orders/${o.number}`)).data.order.payment.refunded, 0);
  await settleRefunds(-1);
  assert.equal((await saved(o.number)).payment.refunds[0].status, 'done', 'found at Razorpay');
  assert.equal(pay.sent, 100000);
  // Razorpay is not to be reached at all, then again
  pay.mode = 'lost';
  await boss('POST', `/admin/orders/${o.number}/refund`, { amount: 500, reason: 'Scratch' });
  pay.mode = 'down';
  await settleRefunds(-1);
  assert.equal((await saved(o.number)).payment.refunds[1].status, 'checking');
  pay.mode = 'ok';
  await boss('POST', `/admin/orders/${o.number}/refund/${(await saved(o.number)).payment.refunds[1]._id}/check`);
  x = await saved(o.number);
  assert.equal(x.payment.refunds[1].status, 'done');
  assert.equal(pay.sent, 150000);
  // A clear no gives the amount free again
  pay.mode = 'refuse';
  assert.ok((await boss('POST', `/admin/orders/${o.number}/refund`, { amount: 500, reason: 'Scratch' })).status >= 400);
  x = await saved(o.number);
  assert.equal(x.payment.refunded, 1500);
  assert.equal(x.payment.refunds[2].status, 'failed');
  assert.equal(x.payment.status, 'partly-refunded');
  assert.equal(await M.Outbox.countDocuments({ number: o.number, event: 'refund' }), 2);
});

test('unpaid orders are few and short', async () => {
  const customer = { name: 'Asha Rao', email: 'many@example.com', phone: '9876543210' };
  const c = client();
  for (let i = 0; i < 3; i++) assert.equal((await c('POST', '/orders', orderBody({ customer }))).status, 201);
  assert.equal((await c('POST', '/orders', orderBody({ customer }))).status, 429);
  await M.Order.updateMany({}, { $unset: { visitor: 1 } });
  const rs = [];
  for (let i = 0; i < 9; i++) rs.push((await client()('POST', '/orders', orderBody())).status);
  assert.deepEqual([rs.filter((x) => x === 201).length, rs.at(-1)], [8, 429], 'also with other addresses');
  const old = () => M.Order.collection.updateMany({ status: 'received' }, { $set: { createdAt: new Date(Date.now() - 31 * 6e4) } });
  await old();
  // One of them is being paid at this moment
  const one = await M.Order.findOne({ 'customer.email': 'many@example.com' });
  await M.Order.updateOne({ _id: one._id }, { 'payment.gatewayOrderId': 'order_9', 'payment.method': 'razorpay' });
  pay.tries = [{ id: 'pay_9', status: 'authorized' }];
  await expireUnpaid();
  assert.equal(await M.Order.countDocuments({ status: 'received' }), 1);
  assert.equal((await M.Order.findById(one._id)).status, 'received');
  pay.tries = [];
  await expireUnpaid();
  assert.equal((await M.Order.findById(one._id)).status, 'cancelled');
});

test('an order opens step by step', async () => {
  const o = await makeOrder(client(), { shipTo: { ...address, line1: '77 Secret Lane' } });
  const url = `/orders/${o.number}`;
  await M.MessageTemplate.updateOne({ key: 'paid' }, { active: true });
  assert.equal((await client()('GET', url)).status, 404);
  // Number and mobile: the state only
  const t = client();
  assert.deepEqual((await t('POST', '/orders/track', { number: o.number, contact: '9876543210' })).data, { number: o.number });
  const seen = await t('GET', url);
  assert.equal(seen.data.order.status, 'received');
  assert.ok(!/Secret Lane|example\.com|98765/.test(JSON.stringify(seen.data)));
  for (const p of ['cancel', 'returns', 'pay', 'test-payment']) assert.equal((await t('POST', `${url}/${p}`, {})).status, 403, p);
  // The link in the email: everything, but no changes
  const key = (await M.Order.findOne({ number: o.number }).select('+accessKey')).accessKey;
  const l = client();
  assert.equal((await l('POST', `${url}/open`, { key: 'x'.repeat(32) })).status, 404);
  assert.equal((await l('POST', `${url}/open`, { key })).status, 200);
  assert.equal((await l('GET', url)).data.order.shipTo.line1, '77 Secret Lane');
  assert.equal((await l('POST', `${url}/cancel`, {})).status, 403);
  // The code from the email: also changes
  await l('POST', `${url}/code`);
  const code = (await mailTo(o.email, 'is your code')).match(/\b(\d{6}) is your code/)[1];
  assert.equal((await l('POST', `${url}/confirm`, { code: code === '111111' ? '222222' : '111111' })).status, 400);
  assert.equal((await l('POST', `${url}/confirm`, { code })).status, 200);
  assert.equal((await l('POST', `${url}/confirm`, { code })).status, 400, 'once');
  assert.equal((await l('POST', `${url}/cancel`, { reason: 'https://evil.example' })).data.order.status, 'cancelled');
  assert.ok(!mails.some((m) => plain(m).includes('evil.example')));
  // Old links stop
  await M.Order.collection.updateOne({ number: o.number }, { $set: { 'history.$[].at': new Date(Date.now() - 61 * 864e5) } });
  assert.equal((await client()('POST', `${url}/open`, { key })).status, 404);
});

test('five wrong codes end a code', async () => {
  const o = await makeOrder();
  const t = client();
  await t('POST', '/orders/track', { number: o.number, contact: o.email });
  await t('POST', `/orders/${o.number}/code`);
  const code = (await mailTo(o.email, 'is your code')).match(/\b(\d{6}) is your code/)[1];
  await Promise.all(Array.from({ length: 12 }, () => t('POST', `/orders/${o.number}/confirm`, { code: code === '111111' ? '222222' : '111111' })));
  assert.equal((await t('POST', `/orders/${o.number}/confirm`, { code })).status, 400);
});

test('visitors cannot put their own words into emails', async () => {
  const c = client();
  for (const name of ['Win now https://evil.example', 'www.evil.example', '<b>Bob</b>']) assert.equal((await c('POST', '/orders', orderBody({ customer: { name, email: 'v@example.com', phone: '9876543210' } }))).status, 400, name);
  const o = await makeOrder(c, { items: [{ ...SHOE, design: { look: 0, name: 'evil.example prize', text: [{ kind: 'name', value: 'X', place: 'constructor' }] } }] });
  await c('POST', `/orders/${o.number}/test-payment`);
  assert.ok(!mails.some((m) => plain(m).includes('evil.example')));
});

test('accounts belong to the owner of the email', async () => {
  await unlimited();
  const thief = client();
  const email = 'owner@example.com';
  assert.deepEqual(await thief('POST', '/account/register', { name: 'Thief', email, password: 'thief-password' }), { status: 202, data: { sent: true } });
  const first = (await mailTo(email, 'finish your account')).match(/#key=([a-f0-9]+)/)[1];
  assert.equal((await thief('POST', '/account/login', { email, password: 'thief-password' })).status, 403);
  assert.equal((await client()('POST', '/account/confirm', { key: first, password: 'guess-again' })).status, 400);
  const c = client();
  await c('POST', '/account/register', { name: 'Owner', email, password: 'owner-password' });
  await mailTo(email, 'Hello Owner');
  assert.equal((await thief('POST', '/account/confirm', { key: first, password: 'thief-password' })).status, 400, 'the first link is gone');
  const key = lastMail(email).match(/#key=([a-f0-9]+)/)[1];
  assert.equal((await c('POST', '/account/confirm', { key, password: 'owner-password' })).data.me.name, 'Owner');
  assert.deepEqual((await thief('POST', '/account/register', { name: 'Thief', email, password: 'thief-password' })).data, { sent: true });
  await mailTo(email, 'you already have one');
  assert.equal((await client()('POST', '/account/login', { email, password: 'owner-password' })).status, 200);
  for (const password of ['password123', 'aaaaaaaaaa', email]) assert.equal((await client()('POST', '/account/register', { name: 'A', email: email, password })).status, 400, password);

  // A reset link ends with the next password change
  await client()('POST', '/account/forgot', { email });
  const reset = (await mailTo(email, 'account/reset#key=')).match(/reset#key=([a-f0-9]+)/)[1];
  assert.equal((await c('POST', '/account/password', { current: 'owner-password', password: 'owner-password-2' })).status, 200);
  assert.equal((await thief('POST', '/account/reset', { key: reset, password: 'thief-password' })).status, 400);

  // Export and delete
  const o = await makeOrder(c, { customer: { name: 'Owner', email, phone: '9876543210' } });
  const all = (await c('GET', '/account/export')).data;
  assert.equal(all.orders[0].number, o.number);
  assert.equal(all.account.password, undefined);
  assert.equal((await c('POST', '/account/delete', { password: 'nope' })).status, 400);
  assert.equal((await c('POST', '/account/delete', { password: 'owner-password-2' })).status, 200);
  assert.equal(await M.Customer.countDocuments({ email }), 0);
  assert.ok(await saved(o.number));
  assert.equal((await boss('POST', `/admin/customers/${email}/erase`)).status, 200);
});

test('guessing the password of a customer stops', async () => {
  await M.Customer.create({ name: 'Old', email: 'old@example.com', password: 'x' });
  const c = client();
  let last;
  for (let i = 0; i < 9; i++) last = await c('POST', '/account/login', { email: 'old@example.com', password: 'nope' });
  assert.equal(last.status, 429);
});

test('staff see only what their work needs', async () => {
  const o = await makeOrder();
  await o.c('POST', `/orders/${o.number}/test-payment`);
  await M.Order.updateOne({ number: o.number }, { 'payment.method': 'cod', 'payment.status': 'pending' });
  await boss('POST', '/admin/staff', { name: 'Shelf Person', email: 'shelf@example.com', role: 'stock', password: 'given-first-1' });
  await boss('POST', '/admin/staff', { name: 'Parcel Person', email: 'parcel@example.com', role: 'ship', password: 'given-first-1' });
  await boss('POST', '/admin/staff', { name: 'Work Person', email: 'work@example.com', role: 'prod', password: 'given-first-1' });
  const [shelf, parcel, work] = await Promise.all(['shelf', 'parcel', 'work'].map((n) => newStaff(`${n}@example.com`, `${n}-of-the-shop`, 'given-first-1')));
  assert.equal((await shelf('GET', '/admin/orders')).status, 403);
  const home = (await shelf('GET', '/admin/reports/home')).data;
  assert.equal(home.late, undefined);
  const p = (await parcel('GET', `/admin/orders/${o.number}`)).data;
  assert.equal(p.order.totals, undefined);
  assert.equal(p.order.collect, 22999, 'what the courier collects');
  const w = (await work('GET', `/admin/orders/${o.number}`)).data;
  assert.equal(w.order.collect, undefined);
  assert.ok(w.messages.length && w.messages.every((m) => m.body === undefined));
  assert.ok(!/22,999/.test(JSON.stringify(w)));
  assert.equal((await work('GET', `/admin/customers/${o.email}`)).status, 403);
  await boss('GET', '/admin/subscribers.csv');
  assert.ok(await M.Audit.exists({ action: 'Downloaded the newsletter list' }));
  assert.equal((await boss('PUT', '/admin/settings/constructor', { value: {} })).status, 404);
});

test('the daily clean up keeps what is used', async () => {
  const dir = path.join(uploads, 'artwork');
  fs.mkdirSync(dir, { recursive: true });
  const name = (c) => `${c.repeat(24)}.webp`;
  for (const c of ['a', 'b', 'c']) fs.writeFileSync(path.join(dir, name(c)), 'x');
  const old = new Date(Date.now() - 100 * 864e5);
  for (const c of ['a', 'b']) fs.utimesSync(path.join(dir, name(c)), old, old);
  const o = await makeOrder();
  await M.Order.updateOne({ number: o.number }, { 'items.0.design': { art: `/uploads/artwork/${name('a')}` } });
  const p = await M.Product.findOne({ slug: SHOE.product });
  await M.Design.create({ code: 'old', product: p._id, design: {} });
  await M.Design.collection.updateOne({ code: 'old' }, { $set: { createdAt: new Date(Date.now() - 200 * 864e5) } });
  const done = await cleanUp();
  assert.deepEqual([done.pictures, done.designs], [1, 1]);
  assert.deepEqual(fs.readdirSync(dir).sort(), [name('a'), name('c')]);
});

test('the live shop refuses unsafe settings', async () => {
  const { spawnSync } = await import('node:child_process');
  const start = (env) => spawnSync(process.execPath, ['-e', "import('./src/config.js').then(() => console.log('ok'), (e) => console.log(e.message))"], { cwd: new URL('..', import.meta.url), env: { PATH: process.env.PATH, ...env }, encoding: 'utf8' }).stdout;
  const secrets = { JWT_SECRET: 'x'.repeat(32), REVALIDATE_SECRET: 'y'.repeat(32) };
  assert.match(start({ NODE_ENV: 'production', ...secrets }), /^ok/);
  assert.match(start({ NODE_ENV: 'production', ...secrets, ALLOW_TEST_PAYMENTS: 'true' }), /Test payments are on/);
  assert.match(start({}), /Set a random value/, 'no NODE_ENV counts as live');
});
