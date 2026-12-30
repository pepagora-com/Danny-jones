/** Rules that need no database and no server. Run alone with: npm run test:unit */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import mongoose from 'mongoose';

// Loading the models must not wait for a connection
mongoose.set('autoIndex', false);
mongoose.set('autoCreate', false);
Object.assign(process.env, { NODE_ENV: 'test', RAZORPAY_KEY_ID: 'key', RAZORPAY_KEY_SECRET: 'secret', RAZORPAY_WEBHOOK_SECRET: 'hook' });

const { csvCell, escapeRegex, money, page, safeEqual, slugify, text } = await import('../src/lib/util.js');
const { sizeText, taxOn } = await import('../src/services/pricing.js');
const { checkMove } = await import('../src/services/orders.js');
const { cleanDesign, lookDesign, priceDesign } = await import('../src/services/designs.js');
const { checkoutSignatureOk, webhookSignatureOk } = await import('../src/services/razorpay.js');
const { engineMaterials, publicSettings } = await import('../src/services/settings.js');
const { configure } = await import('../src/engine/design-engine.js');
const { orderSchema, phone } = await import('../src/routes/schemas.js');
const { ROLES } = await import('../src/lib/constants.js');

const data = JSON.parse(fs.readFileSync(new URL('../seed/catalog.json', import.meta.url)));
configure({ materials: engineMaterials(data.materials.map((m) => ({ active: true, ...m }))), charges: data.charges });
const oxford = data.products.find((p) => p.slug === 'custom-oxford-shoes');
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 0.005, `${what}: ${a} is not ${b}`);

/* ---------------- Small helpers ---------------- */

test('money is written the Indian way', () => {
  assert.equal(money(123456.4), '₹1,23,456');
  assert.equal(money(undefined), '₹0');
});

test('addresses of pages', () => {
  assert.equal(slugify('  Azor Pompei / Oxford!  '), 'azor-pompei-oxford');
  assert.equal(slugify('Crème Brûlée'), 'creme-brulee', 'an accent does not cut a word in two');
  assert.equal(slugify(null), '');
  assert.ok(slugify('a'.repeat(200)).length <= 70);
});

test('cells of the Excel export cannot run as a formula', () => {
  assert.equal(csvCell('=1+1'), "'=1+1");
  assert.equal(csvCell('@cmd'), "'@cmd");
  assert.equal(csvCell(-5), '-5', 'a real number stays a number');
  assert.equal(csvCell('a "b", c'), '"a ""b"", c"');
  assert.equal(csvCell(null), '');
});

test('page numbers and search words are kept within limits', () => {
  assert.deepEqual(page({ page: '3', limit: '10' }), { limit: 10, number: 3, skip: 20 });
  assert.deepEqual(page({ page: '-2', limit: '9999' }), { limit: 200, number: 1, skip: 0 });
  assert.equal(text({ $ne: '' }), '');
  assert.equal(text('  abc ', 2), 'ab');
  assert.ok(new RegExp(escapeRegex('a.*(b')).test('a.*(b'));
});

test('secrets are compared whole', () => {
  assert.ok(safeEqual('abc', 'abc'));
  assert.ok(!safeEqual('abc', 'abd'));
  assert.ok(!safeEqual('abc', 'abcd'));
});

/* ---------------- GST ---------------- */

const settings = { tax: { mode: 'inclusive', low: 5, high: 18, limit: 2500 }, seller: { state: 'Tamil Nadu' } };
const line = (lineTotal, more = {}) => ({ lineTotal, qty: 1, type: 'dress', ...more });

test('GST inside the price: half and half at home, IGST in another state', () => {
  const home = taxOn([line(11800)], { settings, state: 'Tamil Nadu' });
  near(home.tax, 1800, 'tax');
  near(home.cgst, 900, 'cgst');
  near(home.sgst, 900, 'sgst');
  assert.equal(home.igst, 0);
  assert.equal(home.total, 11800);
  const away = taxOn([line(11800)], { settings, state: 'Karnataka' });
  near(away.igst, 1800, 'igst');
  assert.equal(away.cgst, 0);
});

test('GST on top of the price', () => {
  const t = taxOn([line(10000)], { shipping: 100, settings: { ...settings, tax: { ...settings.tax, mode: 'exclusive' } } });
  near(t.tax, 1818, 'tax');
  assert.equal(t.total, 11918);
});

test('the low rate ends at the limit, counted per pair and without GST', () => {
  const rate = (total, more) => {
    const l = line(total, more);
    taxOn([l], { settings });
    return l.taxRate;
  };
  assert.equal(rate(2625), 5, '2,500 without GST');
  assert.equal(rate(2626), 18);
  assert.equal(rate(5250, { qty: 2 }), 5, 'two pairs of 2,500');
  assert.equal(rate(1000, { type: 'belts' }), 18, 'belts are not footwear');
  assert.equal(rate(9000, { ownRate: 12 }), 12, 'a rate of its own wins');
  assert.equal(rate(9000, { ownRate: 0 }), 0, 'also when it is zero');
});

test('a discount is shared over the lines and lowers the GST', () => {
  const lines = [line(9000), line(3000)];
  const t = taxOn(lines, { off: 1200, shipping: 450, settings });
  near(lines[0].taxable + lines[0].tax, 8100, 'first line');
  near(lines[1].taxable + lines[1].tax, 2700, 'second line');
  assert.equal(t.total, 11250);
  near(Object.values(t.rates).reduce((a, b) => a + b, 0), t.tax, 'the rates add up');
  assert.equal(taxOn([], { settings }).total, 0);
});

test('sizes in words', () => {
  assert.equal(sizeText({ kind: 'custom', type: 'dress' }, 9, 'E'), 'UK 9 (EU 43, US 10), wide');
  assert.equal(sizeText({ kind: 'custom', type: 'belts' }, 34, '35'), '34 inch, 35 mm wide');
  assert.equal(sizeText({ kind: 'standard' }, ''), '');
});

/* ---------------- Designs ---------------- */

test('every look in the catalogue costs its base price or more', () => {
  for (const p of data.products)
    p.looks.forEach((l, i) => {
      const cost = priceDesign(p, lookDesign(p, i));
      assert.ok(cost.total >= p.price && Number.isFinite(cost.total), `${p.name}, ${l.name}: ${cost.total}`);
      assert.ok(cost.standard, `${p.name}, ${l.name} is a ready made look`);
    });
});

test('a changed colour is an own design; cleaning it twice changes nothing', () => {
  const given = lookDesign(oxford, 0);
  given.parts.upper_body = { ...given.parts.upper_body, c: '#1F7A4A' };
  const once = cleanDesign(oxford, structuredClone(given));
  assert.equal(once.parts.upper_body.c, '#1f7a4a');
  assert.equal(priceDesign(oxford, once).standard, false);
  assert.deepEqual(cleanDesign(oxford, structuredClone(once)), once);
});

test('a design is rebuilt from known values only', () => {
  const d = cleanDesign(oxford, {
    look: 999,
    parts: { upper_body: { c: 'javascript:1', m: 'gold', r: 50 }, extra: { c: '#ffffff' } },
    build: { sole: 'free' },
    text: [
      { kind: 'name', value: '<b>Asha</b>' + 'x'.repeat(50), place: 'heel', size: 99, font: 'nope', fin: 'gold' },
      { kind: 'name', value: '   ', place: 'heel' },
      { kind: 'art', src: 'https://evil.example/x.png', place: 'heel' },
      { kind: 'name', value: 'x', place: 'nowhere' },
    ],
  });
  const base = lookDesign(oxford, 0);
  assert.equal(d.look, 0);
  assert.equal(d.parts.extra, undefined);
  assert.equal(d.parts.upper_body.c, base.parts.upper_body.c);
  assert.equal(d.parts.upper_body.m, base.parts.upper_body.m);
  assert.ok(d.parts.upper_body.r <= 1);
  assert.equal(d.build.sole, base.build.sole);
  assert.equal(d.text.length, 1);
  assert.ok(d.text[0].value.length <= 24 && !/[<>]/.test(d.text[0].value));
  assert.equal(d.text[0].size, 3);
  assert.equal(d.text[0].fin, 'print');
  for (const wrong of [null, 'x', []]) assert.throws(() => cleanDesign(oxford, wrong), { status: 400 });
});

/* ---------------- Stages of an order ---------------- */

const order = (status, payment = 'paid', more = {}) => ({ status, payment: { status: payment, method: 'razorpay' }, ...more });
const as = (role) => (right) => ROLES[role].can.includes(right);
const boss = as('super');

test('an order moves only when it may', () => {
  const no = (o, to, status, can = boss) => assert.throws(() => checkMove(o, to, can), { status }, `${o.status} to ${to}`);
  const yes = (o, to, can = boss) => assert.doesNotThrow(() => checkMove(o, to, can), `${o.status} to ${to}`);
  no(order('received', 'pending'), 'approved', 400);
  yes({ status: 'received', payment: { status: 'pending', method: 'cod' } }, 'approved');
  yes(order('paid'), 'approved');
  no(order('paid'), 'paid', 400);
  no(order('paid'), 'nonsense', 400);
  no(order('received', 'pending'), 'paid', 400);
  no(order('ready'), 'shipped', 400);
  yes(order('ready', 'paid', { shipment: { courier: 'DTDC' } }), 'shipped');
  no(order('shipped'), 'cancelled', 400);
  no(order('cancelled'), 'approved', 400);
  no(order('refunded'), 'paid', 400);
  no(order('delivered'), 'refunded', 400);
});

test('each role moves only its own stages', () => {
  assert.doesNotThrow(() => checkMove(order('paid'), 'approved', as('prod')));
  assert.throws(() => checkMove(order('paid'), 'cancelled', as('prod')), { status: 403 });
  assert.throws(() => checkMove(order('paid'), 'approved', as('help')), { status: 403 });
  assert.throws(() => checkMove(order('ready', 'paid', { shipment: { courier: 'DTDC' } }), 'shipped', as('prod')), { status: 403 });
  assert.doesNotThrow(() => checkMove(order('ready', 'paid', { shipment: { courier: 'DTDC' } }), 'shipped', as('ship')));
});

/* ---------------- What comes in ---------------- */

test('mobile numbers in every usual spelling', () => {
  for (const v of ['9876543210', '+91 98765 43210', '09876543210', '919876543210', '98765-43210']) assert.equal(phone.parse(v), '9876543210', v);
  for (const v of ['12345', '1234567890', '+1 202 555 0100', '', undefined]) assert.equal(phone.safeParse(v).success, false, String(v));
});

test('GST numbers and quantities are checked', () => {
  const address = { line1: '1 Test Street', city: 'Chennai', state: 'Tamil Nadu', pin: '600034' };
  const body = (billTo, qty = 1) => ({ items: [{ product: 'x', qty }], idempotencyKey: 'x'.repeat(16), payment: 'test', shipTo: address, customer: { name: 'Asha', email: 'A@Example.com', phone: '9876543210' }, billTo });
  assert.equal(orderSchema.parse(body(null)).customer.email, 'a@example.com');
  assert.ok(orderSchema.safeParse(body({ ...address, gstin: '33abcde1234f1z5' })).success);
  assert.equal(orderSchema.safeParse(body({ ...address, gstin: '33ABCDE' })).success, false);
  for (const qty of [0, -1, 1.5, 21]) assert.equal(orderSchema.safeParse(body(null, qty)).success, false, String(qty));
});

test('payment signatures', () => {
  const sign = (t, k) => crypto.createHmac('sha256', k).update(t).digest('hex');
  assert.ok(checkoutSignatureOk('order_1', 'pay_1', sign('order_1|pay_1', 'secret')));
  assert.ok(!checkoutSignatureOk('order_2', 'pay_1', sign('order_1|pay_1', 'secret')));
  assert.ok(!checkoutSignatureOk('order_1', 'pay_1', undefined));
  assert.ok(webhookSignatureOk('{}', sign('{}', 'hook')));
  assert.ok(!webhookSignatureOk('{ }', sign('{}', 'hook')));
});

test('the website is told no private settings', () => {
  const s = publicSettings({ ...data.settings, secret: 'x', shipping: [{ id: 'a', on: true }, { id: 'b', on: false }] });
  assert.equal(s.secret, undefined);
  assert.equal(s.couriers, undefined);
  assert.equal(s.teams, undefined);
  assert.deepEqual(s.shipping.map((x) => x.id), ['a']);
});
