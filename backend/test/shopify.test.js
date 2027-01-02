/** The designer inside a Shopify shop, against a throw-away database and a pretend Shopify. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import sharp from 'sharp';

const base0 = process.env.TEST_MONGO_URL || 'mongodb://127.0.0.1:27017/danny_jones_test';
Object.assign(process.env, {
  NODE_ENV: 'test', SITE_URL: 'http://localhost:3000', FRONTEND_URL: 'http://127.0.0.1:9', UPLOAD_DIR: '/tmp/dj-test-uploads',
  MONGO_URL: `${base0}_shopify`, ADMIN_EMAIL: 'boss@example.com', ADMIN_PASSWORD: 'first-password',
  SHOPIFY_STORE: 'test-shop.myshopify.com', SHOPIFY_CLIENT_ID: 'id', SHOPIFY_CLIENT_SECRET: 'secret',
});
console.error = () => {};
const { connect } = await import('../src/db.js');
const { createApp } = await import('../src/app.js');
const { seed } = await import('../seed/seed.js');
const { cleanUp } = await import('../src/services/cleanup.js');
const M = await import('../src/models/index.js');

const real = globalThis.fetch;
const asked = [];
let broken = false;
globalThis.fetch = async (url, o = {}) => {
  const at = String(url);
  if (at.startsWith('http://127.0.0.1')) return real(url, o);
  asked.push(at);
  const json = (x, status = 200) => new Response(JSON.stringify(x), { status });
  if (at.endsWith('/admin/oauth/access_token')) {
    assert.equal(o.body.get('grant_type'), 'client_credentials');
    return json({ access_token: 'key', expires_in: 86399 });
  }
  if (at === 'https://upload.example/') {
    assert.equal(o.body.get('file').type, 'image/webp');
    return broken ? json({}, 500) : new Response(null, { status: 201 });
  }
  assert.ok(at.startsWith('https://test-shop.myshopify.com/admin/api/'), at);
  assert.equal(o.headers['x-shopify-access-token'], 'key');
  const { query, variables: v } = JSON.parse(o.body);
  if (query.includes('stagedUploadsCreate'))
    return json({ data: { stagedUploadsCreate: { stagedTargets: v.input.map((_, i) => ({ url: 'https://upload.example/', resourceUrl: `r${i}`, parameters: [{ name: 'key', value: 'k' }] })), userErrors: [] } } });
  if (query.includes('fileCreate')) return json({ data: { fileCreate: { files: v.files.map((f) => ({ id: `gid://shopify/MediaImage/${f.originalSource}` })), userErrors: [] } } });
  return json({ data: { nodes: v.ids.map((id) => ({ id, fileStatus: 'READY', image: { url: `https://cdn.shopify.com/${id.split('/').pop()}.webp` } })) } });
};

let base, server, picture;
before(async () => {
  await connect(process.env.MONGO_URL);
  await mongoose.connection.dropDatabase();
  await seed();
  picture = await sharp({ create: { width: 2400, height: 1800, channels: 3, background: '#a33' } }).jpeg().toBuffer();
  server = createApp().listen(0);
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  server.close();
  globalThis.fetch = real;
});

const send = async (more = {}, files = 2) => {
  const body = new FormData();
  body.append('data', JSON.stringify({
    product: 'custom-wholecut-oxford-shoes', size: 9, width: 'E', note: 'High instep', views: ['right', 'top'], shopifyVariant: '123', shopifyProduct: '45',
    design: { look: 0, name: 'Evening', parts: { upper_body: { c: '#123456', m: 'suede' } }, text: [{ id: 'a', kind: 'initials', value: 'AB', place: 'heel', font: 'script', fin: 'foil', c: '#ffffff' }] },
    ...more,
  }));
  for (let i = 0; i < files; i++) body.append('pictures', new Blob([picture], { type: 'image/jpeg' }), `${i}.jpg`);
  const res = await fetch(`${base}/shopify/designs`, { method: 'POST', body });
  return { status: res.status, data: await res.json() };
};

test('a finished design is kept, its pictures go to Shopify, and the order can be made from its lines', async () => {
  const { status, data } = await send();
  assert.equal(status, 201, JSON.stringify(data));
  const l = data.lines;
  assert.equal(l.Design, 'Evening');
  assert.match(l.Size, /^UK 9 \(EU 43, US 10\)/);
  assert.equal(l['_Picture outer side'], 'https://cdn.shopify.com/r0.webp');
  assert.equal(l['_Picture top'], 'https://cdn.shopify.com/r1.webp');
  assert.ok(Object.values(l).some((x) => /Suede.*#123456/.test(x)), 'material and colour of the parts');
  assert.match(l._Personalisation, /Initials "AB".*Heel/i);
  assert.equal(l._Note, 'High instep');
  assert.deepEqual(Object.keys(l).filter((k) => !k.startsWith('_')), ['Design', 'Size'], 'the customer sees only these');
  const row = await M.Design.findOne({ code: data.code }).lean();
  assert.equal(row.shopify.variant, '123');
  assert.equal(row.shopify.width, 'E');
  const meta = await sharp(`/tmp/dj-test-uploads/${row.image.replace('/uploads/', '')}`).metadata();
  assert.deepEqual([meta.width, meta.height], [2400, 1800], 'full size');

  const policy = async (at) => (await fetch(base.replace('/api', at))).headers.get('cross-origin-resource-policy');
  assert.equal(await policy(row.image), 'cross-origin', 'the cart of the shop can show the picture');
  assert.equal(await policy('/uploads/artwork/x.webp'), 'same-site', 'other uploads stay closed to other websites');

  await M.Design.collection.updateOne({ code: data.code }, { $set: { createdAt: new Date(0) } });
  await cleanUp();
  assert.ok(await M.Design.exists({ code: data.code }), 'the daily clean up leaves it alone');
});

test('the key of Shopify is asked for once', async () => {
  await send();
  assert.equal(asked.filter((a) => a.endsWith('access_token')).length, 1);
});

test('wrong input is refused and a failed upload leaves no design behind', async () => {
  assert.equal((await send({ size: 99 })).status, 400);
  assert.equal((await send({ shopifyVariant: 'x' })).status, 400);
  assert.equal((await send({}, 1)).status, 400);
  assert.equal((await send({ product: 'nothing' })).status, 404);
  const before = await M.Design.countDocuments();
  broken = true;
  const r = await send();
  broken = false;
  assert.equal(r.status, 502);
  assert.match(r.data.error, /try again/);
  assert.equal(await M.Design.countDocuments(), before);
});
