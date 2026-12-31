import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import mongoose from 'mongoose';

// Runs against a throw-away database; needs a MongoDB on this machine
Object.assign(process.env, {
  NODE_ENV: 'test', SITE_URL: 'http://localhost:3000', ALLOW_TEST_PAYMENTS: 'true', FRONTEND_URL: 'http://127.0.0.1:9',
  STAFF_TWO_STEP: 'false', MAX_OPEN_ORDERS: '999', MAX_OPEN_ORDERS_VISITOR: '999',
  MONGO_URL: process.env.TEST_MONGO_URL || 'mongodb://127.0.0.1:27017/danny_jones_test',
  ADMIN_EMAIL: 'boss@example.com', ADMIN_PASSWORD: 'first-password', RAZORPAY_WEBHOOK_SECRET: 'hook', UPLOAD_DIR: '/tmp/dj-test-uploads',
});
console.error = () => {};
const { connect } = await import('../src/db.js');
const { createApp } = await import('../src/app.js');
const { seed } = await import('../seed/seed.js');
const M = await import('../src/models/index.js');
const { expireUnpaid } = await import('../src/services/orders.js');
const golden = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url)));

let base, server;
before(async () => {
  await connect(process.env.MONGO_URL);
  await mongoose.connection.dropDatabase();
  await seed();
  server = createApp().listen(0);
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  server.close();
});

function client() {
  let cookies = {};
  return async (method, path, body, headers = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: { ...(body && !(body instanceof FormData) ? { 'content-type': 'application/json' } : {}), cookie: Object.entries(cookies).map((c) => c.join('=')).join('; '), ...headers },
      body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
    });
    for (const c of res.headers.getSetCookie()) {
      const [k, v] = c.split(';')[0].split('=');
      if (v) cookies[k] = v;
      else delete cookies[k];
    }
    const text = await res.text();
    let data = text;
    try {
      data = JSON.parse(text);
    } catch {}
    return { status: res.status, data, headers: res.headers };
  };
}
const anyone = client();
const boss = client();
const address = { line1: '1 Test Street', city: 'Chennai', state: 'Tamil Nadu', pin: '600034' };
const orderBody = (items, more = {}) => ({
  items, idempotencyKey: crypto.randomUUID(), payment: 'test', shipTo: address,
  customer: { name: 'Asha Rao', email: 'asha@example.com', phone: '+91 98765 43210' }, ...more,
});
const AZOR = { product: 'swan-neck-oxford-shoes', look: 0, size: 9, width: 'D', qty: 1 };
const place = async (body) => {
  const r = await anyone('POST', '/orders', body);
  assert.equal(r.status, 201, JSON.stringify(r.data));
  return r.data;
};
const slugOf = {};
const paidOrder = async (items = [AZOR]) => {
  const o = await place(orderBody(items));
  const r = await anyone('POST', `/orders/${o.number}/test-payment`);
  assert.equal(r.data.order.status, 'paid');
  return o;
};

test('all 33 designs and bags cost the same as on the original site', async () => {
  for (const p of await M.Product.find().lean()) slugOf[p.model] = p.slug;
  for (const bag of golden('./golden-bags.json')) {
    const { data } = await anyone('POST', '/orders/quote', {
      items: bag.items.map((i) => ({ product: slugOf[i.design.model], size: i.size, width: i.width, qty: i.qty, design: i.design })),
      coupon: bag.opt.code, shipping: bag.opt.ship, state: bag.opt.state,
    });
    const t = data.totals;
    const near = (a, b, what) => assert.ok(Math.abs(a - b) < 0.01, `${what}: ${a} is not ${b}`);
    near(t.sub, bag.want.sub, 'sub');
    near(t.discount, bag.want.off, 'discount');
    near(t.shipping, bag.want.ship, 'delivery');
    near(t.tax, bag.want.gst, 'gst');
    near(t.igst, bag.want.igst, 'igst');
    near(t.total, bag.want.total, 'total');
  }
});

test('a browser cannot change prices or send unknown values', async () => {
  const bad = { ...AZOR, unitPrice: 1, design: { look: 0, price: 1, parts: { upper_body: { c: 'red;}', m: 'gold', pt: { id: 'art', src: 'https://evil.example/x.js' } }, hack: { c: '#fff' } }, build: { sole: 'free' }, text: [{ kind: 'name', value: '<script>x</script>', place: 'heel' }] } };
  const { data } = await anyone('POST', '/orders/quote', { items: [bad] });
  assert.equal(data.lines[0].unitPrice, 22999 + 300);
  const o = await place(orderBody([bad]));
  const saved = await M.Order.findOne({ number: o.number }).lean();
  const d = saved.items[0].design;
  assert.equal(d.parts.hack, undefined);
  assert.equal(d.parts.upper_body.c, '#0e6470');
  assert.equal(d.parts.upper_body.pt, undefined);
  assert.ok(!/[<>]/.test(d.text[0].value));
  const wrong = await anyone('POST', '/orders', orderBody([AZOR], { expectedTotal: 5 }));
  assert.equal(wrong.status, 409);
});

test('checkout reports each wrong field', async () => {
  const r = await anyone('POST', '/orders', orderBody([AZOR], { customer: { name: 'A', email: 'x', phone: '123' }, shipTo: { ...address, pin: '12' } }));
  assert.equal(r.status, 400);
  assert.deepEqual(Object.keys(r.data.fields).sort(), ['customer.email', 'customer.name', 'customer.phone', 'shipTo.pin']);
  const empty = await anyone('POST', '/orders', orderBody([AZOR], { shipTo: {} }));
  assert.equal(empty.data.fields['shipTo.pin'], 'Enter a 6 digit PIN code');
  assert.equal((await anyone('POST', '/orders', orderBody([{ ...AZOR, size: 99 }]))).status, 400);
  assert.equal((await anyone('POST', '/orders', orderBody([AZOR], { payment: 'cod' }))).status, 400);
});

test('two clicks make one order', async () => {
  const body = orderBody([AZOR]);
  const [a, b, c] = await Promise.all([1, 2, 3].map(() => anyone('POST', '/orders', body)));
  assert.equal(new Set([a, b, c].map((x) => x.data.number)).size, 1, JSON.stringify([a.data, b.data, c.data]));
  assert.equal(await M.Order.countDocuments({ idempotencyKey: body.idempotencyKey }), 1);
});

test('orders are private', async () => {
  const o = await place(orderBody([AZOR]));
  const other = client();
  assert.equal(o.key, undefined);
  assert.equal((await anyone('GET', `/orders/${o.number}`)).status, 200, 'the browser that ordered');
  assert.equal((await other('GET', `/orders/${o.number}`)).status, 404);
  assert.equal((await anyone('POST', '/orders/track', { number: o.number, contact: 'other@example.com' })).status, 404);
  const found = await other('POST', '/orders/track', { number: o.number, contact: '9876543210' });
  assert.deepEqual(found.data, { number: o.number });
  assert.equal((await anyone('GET', '/admin/orders')).status, 401);
  assert.equal((await anyone('POST', '/orders/quote', { items: [] }, { origin: 'https://evil.example' })).status, 403);
});

test('administrator signs in', async () => {
  assert.equal((await boss('POST', '/admin/login', { email: 'boss@example.com', password: 'nope' })).status, 401);
  assert.equal((await boss('POST', '/admin/login', { email: { $gt: '' }, password: 'x' })).status, 400);
  const r = await boss('POST', '/admin/login', { email: 'Boss@example.com', password: 'first-password' });
  assert.equal(r.status, 200);
  assert.match(r.headers.get('set-cookie'), /HttpOnly.*SameSite=Strict/i);
});

test('the last pair is sold once', async () => {
  const p = await M.Product.findOne({ slug: AZOR.product }).lean();
  const add = await boss('POST', '/admin/products', { name: 'Shoe cream', sku: 'DJ-CARE-1', type: 'dress', price: 450, sizes: [] });
  assert.equal(add.status, 201, JSON.stringify(add.data));
  await boss('PUT', '/admin/stock', { product: add.data.id, rows: [{ look: 0, size: '', qty: 1 }] });
  const cream = { product: 'shoe-cream', qty: 1 };
  const rs = await Promise.all([1, 2, 3, 4].map(() => anyone('POST', '/orders', orderBody([cream]))));
  assert.equal(rs.filter((r) => r.status === 201).length, 1);
  const won = rs.find((r) => r.status === 201).data;
  assert.equal((await M.Stock.findOne({ product: add.data.id })).qty, 0);
  // Cancelling twice at once gives the pair back once
  await Promise.all([1, 2].map(() => anyone('POST', `/orders/${won.number}/cancel`)));
  assert.equal((await M.Stock.findOne({ product: add.data.id })).qty, 1);
  // A shoe from the shelf arrives sooner; when it is gone the next one is made to order
  await boss('PUT', '/admin/stock', { product: String(p._id), rows: [{ look: 0, size: 9, qty: 1 }] });
  const [x, y] = await Promise.all([1, 2].map(() => place(orderBody([AZOR]))));
  const made = await M.Order.find({ number: { $in: [x.number, y.number] } }).lean();
  assert.deepEqual(made.map((o) => o.items[0].fromStock).sort(), [0, 1]);
});

test('a coupon with one use is used once', async () => {
  await boss('POST', '/admin/coupons', { code: 'once', type: 'amount', value: 500, limit: 1 });
  const rs = await Promise.all([1, 2, 3].map(() => anyone('POST', '/orders', orderBody([AZOR], { coupon: 'ONCE' }))));
  assert.equal(rs.filter((r) => r.status === 201).length, 1);
});

test('the whole life of an order', async () => {
  const o = await place(orderBody([AZOR]));
  const url = `/admin/orders/${o.number}`;
  const move = (to, note) => boss('POST', `${url}/status`, { to, note });
  assert.equal((await move('approved')).status, 400, 'unpaid orders do not go into production');
  await anyone('POST', `/orders/${o.number}/test-payment`);
  for (const to of ['approved', 'queued', 'making', 'quality', 'packing', 'ready']) assert.equal((await move(to)).status, 200, to);
  assert.equal((await move('shipped')).status, 400, 'needs a parcel');
  assert.equal((await boss('PUT', `${url}/shipment`, { courier: 'Delhivery', tracking: 'AB123', url: 'https://www.delhivery.com/' })).status, 200);
  assert.equal((await boss('POST', `${url}/shipment/status`, { to: 'transit' })).data.order.status, 'shipped');
  assert.equal((await boss('POST', `${url}/shipment/status`, { to: 'out' })).status, 200);
  assert.equal((await boss('POST', `${url}/shipment/status`, { to: 'delivered' })).data.order.status, 'delivered');
  const [i1, i2] = await Promise.all([1, 2].map(() => boss('POST', `${url}/invoice`)));
  const number = (await M.Order.findOne({ number: o.number })).invoice.number;
  assert.match(number, /^DJ\/\d\d-\d\d\/0001$/);
  assert.ok(i1.status === 200 && i2.status === 200);

  const seen = (await anyone('GET', `/orders/${o.number}`)).data.order;
  assert.equal(seen.statusName, 'Delivered');
  assert.equal(seen.notes, undefined);
  assert.equal((await anyone('POST', `/orders/${o.number}/returns`, { kind: 'return', reason: 'Too small' })).status, 201);
  assert.equal((await anyone('POST', `/orders/${o.number}/returns`, { kind: 'return', reason: 'Too small' })).status, 400);
  const back = (await boss('GET', url)).data.order.returns[0]._id;
  assert.equal((await boss('POST', `${url}/returns/${back}`, { to: 'received' })).status, 200);
  assert.equal((await boss('POST', `${url}/returns/${back}`, { to: 'refunded' })).status, 400);
  assert.equal((await boss('POST', `${url}/refund`, { amount: 999999, reason: 'Too small' })).status, 400);
  // Two managers press refund at the same moment
  const rs = await Promise.all([1, 2].map(() => boss('POST', `${url}/refund`, { amount: 22999, reason: 'Too small' })));
  assert.equal(rs.filter((r) => r.status === 200).length, 1);
  assert.equal((await boss('POST', `${url}/returns/${back}`, { to: 'refunded' })).status, 200);
  const end = await M.Order.findOne({ number: o.number }).lean();
  assert.equal(end.payment.refunded, 22999);
  assert.equal(end.status, 'refunded');
  const sent = (await M.Outbox.find({ number: o.number }).lean()).map((m) => m.event);
  for (const e of ['paid', 'approved', 'making', 'ready', 'shipped', 'out', 'delivered', 'return', 'refund']) assert.ok(sent.includes(e), `message ${e}`);
  assert.ok(!(await M.Outbox.exists({ body: /key=/ })), 'private links stay out of the log');
});

test('the workshop gets every part of a design', async () => {
  const o = await paidOrder([{ ...AZOR, design: { look: 1, parts: { upper_body: { c: '#1f4fa8', m: 'suede', g: 'waxed' } }, build: { sole: 'commando' }, text: [{ kind: 'initials', value: 'RG', place: 'heel', fin: 'foil', c: '#d1a448' }] } }]);
  const { data } = await boss('GET', `/admin/orders/${o.number}/sheet`);
  const s = data.items[0].sheet;
  const upper = s.components.find((c) => c.id === 'upper_body');
  assert.equal(upper.material, 'Suede');
  assert.equal(upper.colour.hex, '#1F4FA8');
  assert.equal(s.build.sole.value, 'Lugged rubber');
  assert.equal(s.personalisation[0].text, 'RG');
});

test('payment messages from Razorpay are checked and counted once', async () => {
  const o = await place(orderBody([AZOR]));
  await M.Order.updateOne({ number: o.number }, { 'payment.gatewayOrderId': 'order_1', 'payment.method': 'razorpay' });
  const send = (amount, secret = 'hook') => {
    const raw = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_1', order_id: 'order_1', amount } } } });
    return fetch(base + '/webhooks/razorpay', { method: 'POST', body: raw, headers: { 'x-razorpay-signature': crypto.createHmac('sha256', secret).update(raw).digest('hex') } });
  };
  assert.equal((await send(2299900, 'wrong')).status, 400);
  await send(100);
  assert.equal((await M.Order.findOne({ number: o.number })).payment.status, 'pending');
  await Promise.all([send(2299900), send(2299900)]);
  const done = await M.Order.findOne({ number: o.number }).lean();
  assert.equal(done.status, 'paid');
  assert.equal(done.history.filter((h) => h.status === 'paid').length, 1);
  assert.equal(await M.Outbox.countDocuments({ number: o.number, event: 'paid' }), 1);
});

test('unpaid orders close after half an hour', async () => {
  const o = await place(orderBody([AZOR]));
  await M.Order.collection.updateOne({ number: o.number }, { $set: { createdAt: new Date(Date.now() - 31 * 6e4) } });
  await expireUnpaid();
  assert.equal((await M.Order.findOne({ number: o.number })).status, 'cancelled');
});

test('each role sees and does only its part', async () => {
  const o = await paidOrder();
  await boss('POST', '/admin/staff', { name: 'Mani', email: 'mani@example.com', role: 'prod', password: 'workshop-one' });
  const mani = client();
  assert.equal((await mani('POST', '/admin/login', { email: 'mani@example.com', password: 'workshop-one' })).status, 200);
  assert.equal((await mani('GET', '/admin/orders')).status, 403, 'must choose an own password first');
  assert.equal((await mani('POST', '/admin/password', { current: 'workshop-one', password: 'workshop-two' })).status, 200);
  const { order } = (await mani('GET', `/admin/orders/${o.number}`)).data;
  assert.equal(order.totals, undefined);
  assert.equal(order.items[0].unitPrice, undefined);
  assert.equal(order.customer.phone, undefined);
  assert.equal(order.shipTo.line1, undefined);
  assert.equal((await mani('POST', `/admin/orders/${o.number}/status`, { to: 'approved' })).status, 200);
  for (const [m, p, b] of [['POST', `/admin/orders/${o.number}/refund`, { amount: 1, reason: 'xx' }], ['POST', `/admin/orders/${o.number}/status`, { to: 'cancelled', note: 'x' }], ['GET', '/admin/settings'], ['GET', '/admin/staff'], ['GET', '/admin/customers'], ['GET', '/admin/orders/export.csv'], ['POST', '/admin/products', {}]])
    assert.equal((await mani(m, p, b)).status, 403, p);
  const me = (await boss('GET', '/admin/staff')).data.rows.find((s) => s.role === 'super');
  assert.equal((await boss('PUT', `/admin/staff/${me._id}`, { ...me, role: 'help' })).status, 400, 'the last Super admin stays');
  const id = (await boss('GET', '/admin/staff')).data.rows.find((s) => s.role === 'prod')._id;
  await boss('PUT', `/admin/staff/${id}`, { name: 'Mani', email: 'mani@example.com', role: 'prod', active: false });
  assert.equal((await mani('GET', '/admin/orders')).status, 401, 'a closed account is out at once');
});

test('products are changed in the admin and seen in the shop', async () => {
  const rows = (await boss('GET', '/admin/products')).data.rows;
  const id = rows.find((p) => p.slug === AZOR.product)._id;
  const { product } = (await boss('GET', `/admin/products/${id}`)).data;
  const save = (more) => boss('PUT', `/admin/products/${id}`, { ...product, ...more });
  assert.equal((await save({ slug: 'custom-boots' })).status, 400);
  assert.equal((await save({ slug: 'admin' })).status, 400);
  assert.equal((await save({ price: 25000 })).status, 200);
  assert.equal((await anyone('POST', '/orders/quote', { items: [AZOR] })).data.totals.total, 25000);
  const copy = await boss('POST', '/admin/products', { ...product, copyOf: id, name: 'Azor Night', sku: 'DJ-OX-199', slug: 'azor-night', price: 30000 });
  assert.equal(copy.status, 201, JSON.stringify(copy.data));
  const two = await anyone('POST', '/orders/quote', { items: [AZOR, { ...AZOR, product: 'azor-night' }] });
  assert.equal(two.data.totals.sub, 55000, 'two products can share one 3D model');
  assert.equal((await save({ price: 22999, active: false })).status, 200);
  assert.equal((await anyone('GET', `/catalog/resolve/${AZOR.product}`)).status, 404);
  assert.equal((await anyone('POST', '/orders', orderBody([AZOR]))).status, 400);
  await save({ price: 22999, active: true });
  const m = (await boss('GET', '/admin/materials')).data.rows.find((x) => x.key === 'patent');
  const patent = [{ ...AZOR, design: { look: 0, parts: { upper_body: { m: 'patent', c: '#1f4fa8' } } } }];
  const was = (await anyone('POST', '/orders/quote', { items: patent })).data.totals.total;
  await boss('PUT', `/admin/materials/${m._id}`, { ...m, charge: m.charge + 1000 });
  const now = (await anyone('POST', '/orders/quote', { items: patent })).data.totals.total;
  assert.ok(now > was, `${now} > ${was}`);
  await boss('PUT', `/admin/materials/${m._id}`, m);
});

test('customers: account, addresses, saved designs, password reset', async () => {
  const c = client();
  assert.equal((await c('POST', '/account/register', { name: 'Ravi', email: 'ravi@example.com', password: 'short' })).status, 400);
  assert.equal((await c('POST', '/account/register', { name: 'Ravi', email: 'ravi@example.com', password: 'long enough' })).status, 201);
  assert.equal((await c('GET', '/account/me')).data.me.name, 'Ravi');
  assert.equal((await c('POST', '/account/addresses', address)).status, 201);
  const code = (await c('POST', '/account/designs', { product: AZOR.product, name: 'Mine', design: { look: 2 } })).data.code;
  assert.equal((await anyone('GET', `/account/designs/${code}`)).data.name, 'Mine');
  assert.equal((await c('GET', '/account/designs')).data.designs.length, 1);
  assert.equal((await c('PUT', `/account/wishlist/${AZOR.product}`)).data.on, true);
  const o = await c('POST', '/orders', orderBody([AZOR]));
  assert.equal((await c('GET', '/account/orders')).data.orders[0].number, o.data.number);
  assert.equal((await c('GET', `/orders/${o.data.number}`)).status, 200, 'own orders open');
  assert.equal((await c('GET', '/admin/orders')).status, 401);
  assert.deepEqual((await anyone('POST', '/account/forgot', { email: 'nobody@example.com' })).data, { ok: true });
});

test('uploads take pictures only', async () => {
  const send = (bytes, name, type) => {
    const f = new FormData();
    f.append('file', new Blob([bytes], { type }), name);
    return anyone('POST', '/uploads/artwork', f);
  };
  assert.equal((await send('<svg onload=alert(1)>', 'x.png', 'image/png')).status, 400);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const ok = await send(png, '../../x.png', 'image/png');
  assert.equal(ok.status, 201);
  assert.match(ok.data.url, /^\/uploads\/artwork\/[a-f0-9]{24}\.webp$/);
});

test('every admin list answers', async () => {
  for (const p of ['reports/home', 'reports/sales', 'orders/board', 'orders/export.csv', 'categories', 'materials', 'palettes', 'coupons', 'pages', 'templates', 'featured', 'stock', 'settings', 'charges', 'content', 'customers', 'customers/asha@example.com', 'reviews', 'history', 'messages', 'staff', 'health', 'subscribers.csv'])
    assert.equal((await boss('GET', `/admin/${p}`)).status, 200, p);
  const { settings } = (await boss('GET', '/admin/settings')).data;
  for (const [k, value] of Object.entries(settings)) {
    const r = await boss('PUT', `/admin/settings/${k}`, { value });
    assert.equal(r.status, 200, `${k}: ${JSON.stringify(r.data)}`);
  }
});

/* ---------------- 3D files, own materials and pictures ---------------- */

/** A shoe of two triangles: one for the sole, one for the upper. */
function glb(change = () => {}, bin) {
  const data = bin || Buffer.from(new Float32Array([0, 0, 0, 3, 0, 0, 0, 0, 1, 0, 0, 0, 3, 1, 0, 0, 1, 1]).buffer);
  const json = {
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0, 1] }],
    nodes: [{ mesh: 0, name: 'Sole', extras: { component: 'laces' } }, { mesh: 1, name: 'Upper' }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }, { primitives: [{ attributes: { POSITION: 1 } }] }],
    materials: [{ name: 'secret-material' }], images: [{ uri: 'https://example.com/track.png' }],
    accessors: [0, 36].map((byteOffset) => ({ bufferView: 0, byteOffset, componentType: 5126, type: 'VEC3', count: 3 })),
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 72 }], buffers: [{ byteLength: 72 }],
  };
  change(json);
  let head = Buffer.from(JSON.stringify(json));
  head = Buffer.concat([head, Buffer.alloc((4 - (head.length % 4)) % 4, 32)]);
  const n = (...v) => Buffer.from(new Uint32Array(v).buffer);
  return Buffer.concat([n(0x46546c67, 2, 28 + head.length + data.length, head.length, 0x4e4f534a), head, n(data.length, 0x004e4942), data]);
}
const send = (who, path, bytes) => {
  const f = new FormData();
  f.append('file', new Blob([bytes]), 'x.glb');
  return who('POST', path, f);
};
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const file3d = (url, more) => ({ url, turn: [0, 90, 0], map: [['Sole', 'outsole'], ['Upper', 'upper_body']], cols: { upper_body: '#112233' }, fam: 'sneaker', ...more });

test('a 3D file is written again with nothing but its shape', async () => {
  assert.equal((await send(anyone, '/admin/models', glb())).status, 401);
  const r = await send(boss, '/admin/models', glb());
  assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.match(r.data.url, /^\/uploads\/models\/[a-f0-9]{24}\.glb$/);
  assert.equal(r.data.triangles, 2);
  const saved = fs.readFileSync(`/tmp/dj-test-uploads${r.data.url.slice(8)}`);
  assert.equal(saved.readUInt32LE(8), saved.length);
  assert.doesNotMatch(saved.toString('latin1'), /example\.com|secret-material|extras/);
});

test('damaged and foreign 3D files are refused', async () => {
  const no = async (bytes, why) => {
    const r = await send(boss, '/admin/models', bytes);
    assert.equal(r.status, 400, why);
    return r.data.error;
  };
  await no(PNG, 'a picture');
  await no(Buffer.from('<script>alert(1)</script>'), 'a page');
  await no(glb().subarray(0, 200), 'half a file');
  assert.match(await no(glb((j) => { j.buffers[0].uri = 'http://169.254.169.254/x'; }), 'an address'), /one GLB/);
  assert.match(await no(glb((j) => { j.extensionsRequired = ['KHR_draco_mesh_compression']; }), 'draco'), /Draco/);
  await no(glb((j) => { j.accessors[0].count = 1e9; }), 'more points than there are');
  await no(glb((j) => { j.nodes[0].children = [0]; }), 'a circle');
  await no(glb((j) => { j.scenes[0].nodes = []; }), 'empty');
  await no(glb(undefined, Buffer.from(new Float32Array(18).fill(NaN).buffer)), 'no real numbers');
});

test('a shoe from a 3D file can be added, designed and ordered', async () => {
  const { url } = (await send(boss, '/admin/models', glb())).data;
  const body = (model3d, sku = 'OWN-1') => ({ name: `Own shoe ${sku}`, sku, price: 5000, type: 'sneakers', active: true, model3d });
  for (const wrong of [file3d('/uploads/models/' + 'a'.repeat(24) + '.glb'), file3d('/uploads/models/../../.env'), file3d(url, { map: [['Sole', 'constructor']] }), file3d(url, { map: [['Sole', '']] })])
    assert.equal((await boss('POST', '/admin/products', body(wrong))).status, 400, JSON.stringify(wrong));
  const made = await boss('POST', '/admin/products', body(file3d(url)));
  assert.equal(made.status, 201, JSON.stringify(made.data));
  const { data } = await anyone('GET', '/catalog/designer/own-shoe-own-1');
  assert.equal(data.product.engine.file.url, url);
  assert.ok(data.product.sizes.length > 3);
  const line = { product: 'own-shoe-own-1', look: 0, size: 9, qty: 1 };
  const quote = async (design) => (await anyone('POST', '/orders/quote', { items: [{ ...line, design }] })).data;
  const plain = await quote({ look: 0 });
  assert.equal(plain.totals.sub, 5000);
  const o = await place(orderBody([{ ...line, design: { look: 0, parts: { upper_body: { c: '#ff0000', m: 'suede' }, laces: { c: '#ff0000', m: 'cord' } } } }]));
  const saved = await M.Order.findOne({ number: o.number }).lean();
  assert.deepEqual(Object.keys(saved.items[0].design.parts).sort(), ['outsole', 'upper_body'], 'only parts of this shoe');
  assert.equal(saved.items[0].design.parts.upper_body.c, '#ff0000');
  // The next product is not touched by the parts of this one
  assert.equal((await anyone('POST', '/orders/quote', { items: [AZOR] })).status, 200);
  assert.equal((await boss('PUT', `/admin/products/${made.data.id}/model`, file3d(url, { map: [['Upper', 'vamp']] }))).status, 200);
  assert.deepEqual((await M.Product.findById(made.data.id).lean()).engine.build, []);
  const builtIn = await M.Product.findOne({ slug: AZOR.product }).lean();
  assert.equal((await boss('PUT', `/admin/products/${builtIn._id}/model`, file3d(url))).status, 400);
});

test('own materials and textures reach the designer, the price and the order', async () => {
  const picture = (await send(boss, '/admin/pictures', PNG)).data.url;
  assert.equal((await boss('POST', '/admin/materials/own', { name: 'Fish', base: 'leather', charge: 700, scale: 0.6, texture: 'https://example.com/x.png' })).status, 400);
  const { row } = (await boss('POST', '/admin/materials/own', { name: 'Fish', base: 'leather', charge: 700, scale: 0.6, texture: picture })).data;
  const sent = (await anyone('GET', `/catalog/designer/${AZOR.product}`)).data.materials[row.key];
  assert.deepEqual([sent.n, sent.base, sent.tex, sent.up], ['Fish', 'leather', picture, 700]);
  const quote = async (part) => {
    const r = await anyone('POST', '/orders/quote', { items: [{ ...AZOR, look: 0, design: { look: 0, parts: part ? { upper_body: part } : {} } }] });
    return r.data.totals.sub;
  };
  const base = (await M.Product.findOne({ slug: AZOR.product }).lean()).looks[0].data.r.A[0];
  const before = await quote();
  assert.equal(await quote({ c: base, m: row.key }), before + 700);
  const texture = (await boss('POST', '/admin/library/texture', { name: 'Waves', url: picture })).data.row;
  const { charges } = (await boss('GET', '/admin/charges')).data;
  const waves = { c: base, m: 'leather', pt: { id: 'art', src: picture } };
  assert.equal(await quote(waves), before + charges.pattern, 'a texture of the shop costs as much as a pattern');
  const o = await place(orderBody([{ ...AZOR, design: { look: 0, parts: { upper_body: { c: base, m: row.key } } } }]));
  assert.equal((await boss('PUT', `/admin/materials/${row._id}`, { name: 'Fish 2', base: 'suede', charge: 100, scale: 1, active: true, own: false, texture: '/etc/passwd' })).status, 200);
  const kept = await M.Material.findById(row._id).lean();
  assert.deepEqual([kept.own, kept.texture, kept.name], [true, picture, 'Fish 2']);
  assert.equal((await boss('DELETE', `/admin/materials/own/${row._id}`)).status, 200);
  assert.equal((await boss('DELETE', `/admin/library/texture/${texture._id}`)).status, 200);
  assert.equal(await quote({ c: base, m: row.key }), before, 'no longer offered');
  assert.equal(await quote(waves), before);
  assert.equal((await M.Order.findOne({ number: o.number }).lean()).items[0].design.parts.upper_body.m, row.key, 'the order keeps it');
  const leather = await M.Material.findOne({ key: 'leather' }).lean();
  assert.equal((await boss('DELETE', `/admin/materials/own/${leather._id}`)).status, 404, 'materials of the shop itself stay');
});

test('pictures of the website can be replaced and put back', async () => {
  const picture = (await send(boss, '/admin/pictures', PNG)).data.url;
  const rows = async () => (await boss('GET', '/admin/site-pictures')).data.groups.flatMap((g) => g.rows);
  const all = await rows();
  for (const start of ['look:', 'featured:', 'content:home:story']) {
    const x = all.find((r) => r.slot.startsWith(start));
    const put = (body) => boss('PUT', `/admin/site-pictures/${encodeURIComponent(x.slot)}`, body);
    const now = async () => (await rows()).find((r) => r.slot === x.slot);
    assert.equal((await put({ url: 'javascript:alert(1)' })).status, 400);
    assert.equal((await put({ url: picture, alt: 'New words' })).status, 200);
    assert.deepEqual(await now(), { ...x, url: picture, alt: 'New words', changed: true });
    assert.equal((await put({ first: true })).status, 200);
    assert.equal((await now()).url, x.url);
  }
  assert.equal((await boss('PUT', '/admin/site-pictures/content:site:seller:x', { url: picture })).status, 404);
  const lib = (await boss('POST', '/admin/library/library', { name: 'Front', url: picture })).data.row;
  assert.equal((await boss('GET', '/admin/library/library')).data.rows[0]._id, lib._id);
  assert.equal((await boss('GET', '/admin/library/constructor')).status, 400);
});
