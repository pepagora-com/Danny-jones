import { Coupon, Product, Stock } from '../models/index.js';
import { SHOE_SIZES, WIDTHS } from '../lib/constants.js';
import { addDays, money } from '../lib/util.js';
import { bad } from '../lib/errors.js';
import { shop } from './settings.js';
import { cleanDesign, priceDesign, lookDesign } from './designs.js';

export function sizeText(product, size, width) {
  if (product.kind === 'standard') return size ? String(size) : '';
  if (product.type === 'belts') return `${size} inch${width ? ', ' + width + ' mm wide' : ''}`;
  const row = SHOE_SIZES.find((s) => s[0] === +size);
  return `UK ${size}${row ? ` (EU ${row[1]}, US ${row[2]})` : ''}${width ? ', ' + (WIDTHS[width] || width).toLowerCase() : ''}`;
}

export async function checkCoupon(code, sub) {
  const row = await Coupon.findOne({ code: String(code || '').trim().toUpperCase() }).lean();
  const now = new Date();
  if (!row || !row.active) return { error: 'This code is not valid.' };
  if (row.starts && row.starts > now) return { error: 'This code has not started yet.' };
  if (row.ends && row.ends < now) return { error: 'This code has ended.' };
  if (row.limit && row.used >= row.limit) return { error: 'This code has been used up.' };
  if (sub < (row.min || 0)) return { error: `This code needs an order of ${money(row.min)} or more.` };
  let off = row.type === 'percent' ? Math.round((sub * row.value) / 100) : row.value;
  if (row.maxOff) off = Math.min(off, row.maxOff);
  return { code: row.code, off: Math.min(sub, off), text: row.type === 'percent' ? `${row.value}% off` : `${money(row.value)} off` };
}

/**
 * GST on a list of lines. Each line may have its own rate; the rest follow the
 * footwear rule: `low` percent up to `limit` rupees a pair, `high` percent above.
 */
export function taxOn(lines, { off = 0, shipping = 0, state, settings }) {
  const tax = settings.tax;
  const inclusive = tax.mode !== 'exclusive';
  const sub = lines.reduce((t, l) => t + l.lineTotal, 0);
  const rates = {};
  let total = 0;
  for (const line of lines) {
    const net = line.lineTotal - (sub ? (off * line.lineTotal) / sub : 0);
    const each = net / Math.max(1, line.qty);
    let rate = line.ownRate;
    if (rate == null)
      rate =
        line.type === 'belts'
          ? (tax.belt ?? tax.high)
          : (inclusive ? each / (1 + tax.low / 100) : each) <= tax.limit
            ? tax.low
            : tax.high;
    const amount = inclusive ? net - net / (1 + rate / 100) : (net * rate) / 100;
    line.taxRate = rate;
    line.tax = amount;
    line.taxable = inclusive ? net - amount : net;
    total += amount;
    rates[rate] = (rates[rate] || 0) + amount;
  }
  const shippingRate = lines.length ? Math.max(...lines.map((l) => l.taxRate)) : 0;
  const onShipping = inclusive ? shipping - shipping / (1 + shippingRate / 100) : (shipping * shippingRate) / 100;
  total += onShipping;
  if (onShipping) rates[shippingRate] = (rates[shippingRate] || 0) + onShipping;
  const local = (state || settings.seller.state) === settings.seller.state;
  return {
    sub,
    discount: off,
    shipping,
    tax: total,
    rates,
    cgst: local ? total / 2 : 0,
    sgst: local ? total / 2 : 0,
    igst: local ? 0 : total,
    inclusive,
    shippingTaxRate: shippingRate,
    total: Math.round(sub - off + shipping + (inclusive ? 0 : total)),
  };
}

/**
 * Price a bag. Prices sent by the browser are ignored: everything comes from the
 * database. `strict` (at checkout) refuses a bag with a line that cannot be sold;
 * otherwise such lines come back with a `problem`.
 */
export async function quote(input, { strict = false } = {}) {
  const { settings } = await shop();
  const ids = [...new Set(input.items.map((i) => i.product))];
  const products = Object.fromEntries((await Product.find({ slug: { $in: ids } }).lean()).map((p) => [p.slug, p]));
  const shelf = await Stock.find({ product: { $in: Object.values(products).map((p) => p._id) } }).lean();
  // Lines of the same variant draw on the same shelf
  const left = new Map(shelf.map((s) => [`${s.product}:${s.look}:${s.size}`, s.qty]));

  const lines = [];
  for (const [index, item] of input.items.entries()) {
    const fail = (problem) => {
      if (strict) throw bad(problem, { [`items.${index}`]: problem });
      lines.push({ key: item.key, problem, lineTotal: 0, qty: item.qty, unitPrice: 0, name: products[item.product]?.name || 'Product' });
    };
    const p = products[item.product];
    if (!p || !p.active) {
      fail('This product is no longer sold.');
      continue;
    }
    const sizes = p.sizes || [];
    const size = item.size == null ? '' : String(item.size);
    if (sizes.length && !sizes.map(String).includes(size)) {
      fail('Choose a size.');
      continue;
    }
    const line = {
      key: item.key,
      product: p._id,
      slug: p.slug,
      sku: p.sku,
      kind: p.kind,
      type: p.type,
      name: p.name,
      size,
      qty: item.qty,
      hsn: p.hsn || settings.tax.hsn,
      ownRate: p.taxRate ?? null,
      note: item.note || '',
      look: 0,
      fromStock: 0,
    };
    if (p.kind === 'standard') {
      const id = `${p._id}:0:${size}`;
      const free = left.get(id) || 0;
      if (free < item.qty) {
        fail(free ? `Only ${free} left.` : 'Sold out.');
        continue;
      }
      left.set(id, free - item.qty);
      Object.assign(line, { unitPrice: p.price, fromStock: item.qty, image: p.images?.[0]?.url || '', sizeText: size, option: '' });
    } else {
      const width = (p.widths || []).includes(item.width) ? item.width : p.widths?.[0] || '';
      const design = item.design ? cleanDesign(p, item.design) : lookDesign(p, p.looks[item.look] ? item.look : 0);
      const look = p.looks[design.look];
      const cost = priceDesign(p, design);
      const widthFee = p.type === 'belts' && p.engine.widths ? 0 : settings.charges.width?.[width] || 0;
      const id = `${p._id}:${design.look}:${size}`;
      // Only an unchanged look in regular width can come from the shelf
      const ready = cost.standard && ['D', '35', '40'].includes(width) && (left.get(id) || 0) >= item.qty;
      if (ready) left.set(id, left.get(id) - item.qty);
      Object.assign(line, {
        design,
        look: design.look,
        lookName: look.name,
        width,
        widthText: WIDTHS[width] || '',
        customised: !cost.standard,
        option: design.name || (cost.standard ? look.name : 'Own design'),
        unitPrice: cost.total + widthFee,
        breakdown: [
          { label: p.name, value: cost.base },
          ...cost.lines.map((l) => ({ label: l.label, value: l.v })),
          ...(widthFee ? [{ label: (WIDTHS[width] || width) + ' width', value: widthFee }] : []),
        ],
        fromStock: ready ? item.qty : 0,
        image: cost.standard ? look.image : item.image || look.image,
        sizeText: sizeText(p, size, width),
      });
    }
    line.lineTotal = line.unitPrice * line.qty;
    lines.push(line);
  }

  const good = lines.filter((l) => !l.problem);
  const sub = good.reduce((t, l) => t + l.lineTotal, 0);
  const coupon = input.coupon ? await checkCoupon(input.coupon, sub) : null;
  if (strict && coupon?.error) throw bad(coupon.error, { coupon: coupon.error });
  const methods = (settings.shipping || []).filter((m) => m.on);
  const delivery = methods.find((m) => m.id === input.shipping) || methods[0] || { id: 'std', name: 'Delivery', fee: 0, days: [4, 6] };
  const freeOver = delivery.freeOver && sub - (coupon?.off || 0) >= delivery.freeOver;
  const totals = taxOn(good, {
    off: coupon?.off || 0,
    shipping: good.length && !freeOver ? delivery.fee : 0,
    state: input.state,
    settings,
  });
  const lead = good.length && good.every((l) => l.fromStock >= l.qty) ? settings.lead.ready : settings.lead.custom;
  const now = new Date();
  return {
    lines,
    totals,
    coupon,
    delivery: { id: delivery.id, name: delivery.name, days: delivery.days },
    methods: methods.map((m) => ({ id: m.id, name: m.name, fee: m.fee, days: m.days })),
    eta: { from: addDays(now, lead[0] + delivery.days[0]), to: addDays(now, lead[1] + delivery.days[1]) },
  };
}
