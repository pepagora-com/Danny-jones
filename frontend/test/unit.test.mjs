/** Helpers of the website and the admin. Run with: npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { amount, courierUrl, day, money, plural, time, unit } from '../lib/format.js';
import { code128, inWords } from '../lib/words.js';
import { backToShop, shopifyVisit } from '../lib/shopify.js';

test('prices, dates and counts', () => {
  assert.equal(money(1399999), '₹13,99,999');
  assert.equal(money(undefined), '₹0');
  assert.match(day('2026-12-30T20:00:00Z'), /^31 Dec 2026$/, 'dates are Indian dates');
  assert.match(time('2026-12-30T14:22:00Z'), /^30 Dec, 7:52\spm$/i);
  assert.equal(plural(1, 'day'), '1 day');
  assert.equal(plural(2, 'pair or piece', 'pairs or pieces'), '2 pairs or pieces');
  assert.equal(unit('belts', 1), 'belt');
  assert.equal(unit('dress', 2), 'pairs');
});

test('amounts on an invoice', () => {
  assert.equal(amount(123456.789), '1,23,456.79');
  assert.equal(amount(-0.0000001), '0.00');
  assert.equal(amount(-0.4), '-0.40');
  assert.equal(amount(undefined), '0.00');
});

test('the tracking address follows the courier', () => {
  const couriers = [{ name: 'Test courier', url: '' }, { name: 'Delhivery', url: 'https://www.delhivery.com/' }, { name: 'Blue Dart', url: 'https://www.bluedart.com/' }];
  assert.equal(courierUrl(couriers, 'Delhivery', undefined), 'https://www.delhivery.com/');
  assert.equal(courierUrl(couriers, 'Blue Dart', 'https://www.delhivery.com/'), 'https://www.bluedart.com/');
  assert.equal(courierUrl(couriers, 'Test courier', 'https://www.delhivery.com/'), '');
  assert.equal(courierUrl(couriers, 'Blue Dart', 'https://example.com/t/1'), 'https://example.com/t/1', 'typed by hand');
});

test('amounts in words', () => {
  assert.equal(inWords(0), 'Zero rupees only');
  assert.equal(inWords(13049), 'Thirteen thousand forty-nine rupees only');
  assert.equal(inWords(100000), 'One lakh rupees only');
  assert.equal(inWords(12345678), 'One crore twenty-three lakh forty-five thousand six hundred seventy-eight rupees only');
  assert.equal(inWords(999.6), 'One thousand rupees only');
});

test('barcodes have the right length and check digit', () => {
  // 11 units a sign, with start and check digit, 13 for the stop, 10 white on each side
  for (const t of ['DJ-1002', 'E2E12345', 'A']) assert.equal(code128(t).width, 11 * (t.length + 2) + 13 + 20, t);
  // Start B, "A" (33), check digit (104 + 33) % 103 = 34, stop
  const black = (pattern) => [...pattern].filter((_, i) => i % 2 === 0).join('');
  assert.equal(code128('A').bars.map((b) => b[1]).join(''), ['211214', '111323', '131123', '2331112'].map(black).join(''));
});

test('website and API use the same design engine', () => {
  const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
  assert.equal(read('../lib/design-engine.js'), read('../../backend/src/engine/design-engine.js'), 'run npm run sync:engine');
});

test('a visit from a Shopify shop', () => {
  const q = { shopify: '1', variant: '12', product: '3', state: 'a'.repeat(20), return: 'https://shop.myshopify.com/products/x?preview_theme_id=1#old' };
  const visit = shopifyVisit(q, 'shop.myshopify.com');
  assert.equal(visit.back, 'https://shop.myshopify.com/products/x?preview_theme_id=1');
  for (const wrong of [
    { return: 'https://evil.example/' }, { return: 'https://shop.myshopify.com.evil.example/' }, { return: 'https://a@shop.myshopify.com/' },
    { return: 'javascript:alert(1)' }, { return: 'http://shop.myshopify.com/' }, { variant: '1;2' }, { state: 'short' }, { shopify: undefined },
  ]) assert.equal(shopifyVisit({ ...q, ...wrong }, 'shop.myshopify.com'), null, JSON.stringify(wrong));
  assert.equal(shopifyVisit(q, ''), null, 'off without a shop');

  const [page, answer] = backToShop(visit, { Design: 'Mänty 👞' }).split('#dj-design=');
  assert.equal(page, visit.back);
  assert.deepEqual(JSON.parse(Buffer.from(answer, 'base64url').toString()), { v: '12', s: q.state, p: { Design: 'Mänty 👞' } });
});
