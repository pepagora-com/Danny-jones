import { Router } from 'express';
import { Category, Featured, Page, Product, Review, Stock, Setting, Subscriber } from '../models/index.js';
import { shop, publicSettings } from '../services/settings.js';
import { priceDesign, lookDesign, upperMaterials } from '../services/designs.js';
import { missing, parse } from '../lib/errors.js';
import { page, text, escapeRegex, addDays } from '../lib/util.js';
import { SHOE_SIZES, STATES, WIDTHS, RETURN_REASONS } from '../lib/constants.js';
import { config } from '../config.js';
import { razorpayReady } from '../services/razorpay.js';
import { z } from 'zod';

const r = Router();
const live = { active: true };

const imagesOf = (p) => {
  if (p.images?.length) return p.images;
  const looks = p.looks.filter((l) => l.active !== false && l.image);
  return looks.map((l) => ({ url: l.image, alt: l.alt || `${p.name}, ${l.name}` }));
};
/** A product as a card in a list. */
export const card = (p) => {
  const looks = (p.looks || []).map((l, index) => ({ index, name: l.name, plain: !!l.plain, image: l.image, alt: l.alt || undefined, active: l.active !== false }));
  const plain = looks.find((l) => l.plain && l.active);
  const first = looks.find((l) => l.active && !l.plain) || plain;
  return {
    id: p._id, slug: p.slug, sku: p.sku, kind: p.kind, type: p.type, name: p.name, short: p.short, nick: p.nick, line: p.line,
    price: p.price, comparePrice: p.comparePrice, fresh: p.fresh, bestSeller: p.bestSeller, rating: p.rating,
    image: first?.image || p.images?.[0]?.url || '', plainImage: plain?.image || '', firstLook: first?.index ?? 0,
    looks: looks.filter((l) => l.active), categories: p.categories, h1: p.seo?.h1, updatedAt: p.updatedAt,
  };
};
const priceOfLooks = (p) =>
  p.kind === 'custom' ? p.looks.map((l, i) => (l.active === false ? null : priceDesign(p, lookDesign(p, i)).total)) : [];

/** Everything the frame of the site needs: menu, footer, shop details. */
r.get('/site', async (req, res) => {
  const [{ settings }, categories, pages, popular] = await Promise.all([
    shop(),
    Category.find(live).sort('order').lean(),
    Page.find(live).select('key slug title footer seo').lean(),
    Product.find({ ...live, 'seo.noindex': { $ne: true } }).sort('order').limit(40).select('slug seo.h1 type').lean(),
  ]);
  const content = settings.content || {};
  res.json({
    settings: publicSettings(settings),
    content: { site: content.site, shoe: content.shoe, order: content.order },
    categories: categories.map((c) => ({ key: c.key, slug: c.slug, name: c.name, image: c.image })),
    slugs: Object.fromEntries(pages.filter((p) => p.key).map((p) => [p.key, p.slug])),
    footerPages: pages.filter((p) => p.footer).map((p) => ({ slug: p.slug, title: p.title })),
    popular: popular.map((p) => ({ slug: p.slug, title: p.seo?.h1, type: p.type })),
  });
});

r.get('/home', async (req, res) => {
  const [{ settings }, products, featured, page, reviews] = await Promise.all([
    shop(),
    Product.find(live).sort('order').lean(),
    Featured.find(live).sort('order').lean(),
    Page.findOne({ key: 'home' }).lean(),
    Review.find({ status: 'shown' }).sort('-createdAt').limit(6).populate('product', 'name slug').lean(),
  ]);
  const byModel = Object.fromEntries(products.filter((p) => p.kind === 'custom').map((p) => [p.model, p]));
  res.json({
    content: settings.content?.home,
    seo: page?.seo,
    products: products.map(card),
    featured: featured
      .filter((f) => byModel[f.model])
      .map((f) => ({ key: f.key, name: f.name, image: f.image, alt: f.alt || undefined, tags: f.tags, product: { slug: byModel[f.model].slug, name: byModel[f.model].name }, price: priceDesign(byModel[f.model], featuredDesign(byModel[f.model], f)).total })),
    reviews: reviews.map((x) => ({ name: x.name, rating: x.rating, text: x.text, product: x.product, at: x.createdAt })),
  });
});

export function featuredDesign(p, f) {
  const d = structuredClone(lookDesign(p, p.looks[f.look] ? f.look : 0));
  for (const id in f.design?.parts || {}) if (d.parts[id]) d.parts[id] = structuredClone(f.design.parts[id]);
  Object.assign(d.build, f.design?.build || {});
  if (f.design?.patina) Object.assign(d.patina, f.design.patina);
  d.name = f.name;
  return d;
}

r.get('/products', async (req, res) => {
  await shop();
  const { limit, skip, number } = page(req.query, 60);
  const q = { ...live };
  if (text(req.query.type)) q.type = text(req.query.type);
  if (text(req.query.kind)) q.kind = text(req.query.kind);
  const words = text(req.query.q, 60);
  if (words) {
    const all = words.split(/\s+/).slice(0, 5).map((w) => new RegExp(escapeRegex(w.replace(/s$/i, '')), 'i'));
    q.$and = all.map((re) => ({ $or: [{ name: re }, { nick: re }, { line: re }, { categories: re }, { type: re }, { 'seo.keyword': re }, { 'looks.name': re }] }));
  }
  const sort = { price: 'price', '-price': '-price', new: '-fresh order' }[req.query.sort] || 'order';
  const [rows, total] = await Promise.all([Product.find(q).sort(sort).skip(skip).limit(limit).lean(), Product.countDocuments(q)]);
  res.json({ products: rows.map((p) => ({ ...card(p), lookPrices: priceOfLooks(p) })), total, page: number, pages: Math.ceil(total / limit) });
});

/** One address space for categories, products and pages, so every slug stays short. */
r.get('/resolve/:slug', async (req, res) => {
  const slug = text(req.params.slug).toLowerCase();
  const [c, p, pg] = await Promise.all([
    Category.findOne({ slug, ...live }).lean(),
    Product.findOne({ slug, ...live }).lean(),
    Page.findOne({ slug, ...live }).lean(),
  ]);
  if (c) return res.json({ kind: 'category', category: c });
  if (pg) return res.json({ kind: 'page', page: pg });
  if (p) return res.json({ kind: 'product', product: await fullProduct(p) });
  throw missing('This page');
});

async function fullProduct(p) {
  const { settings } = await shop();
  const [category, shelf, reviews, more] = await Promise.all([
    Category.findOne({ key: p.type }).lean(),
    Stock.find({ product: p._id, qty: { $gt: 0 } }).lean(),
    Review.find({ product: p._id, status: 'shown' }).sort('-createdAt').limit(20).lean(),
    Product.find({ ...live, type: p.type, _id: { $ne: p._id } }).sort('order').limit(4).lean(),
  ]);
  const std = (settings.shipping || []).find((s) => s.on) || { days: [4, 6], fee: 0 };
  const span = (lead) => ({ from: addDays(new Date(), lead[0] + std.days[0]), to: addDays(new Date(), lead[1] + std.days[1]), days: [lead[0] + std.days[0], lead[1] + std.days[1]] });
  return {
    ...card(p),
    description: p.description,
    sizes: p.sizes,
    widths: (p.widths || []).map((w) => ({ key: w, name: WIDTHS[w] || w, fee: p.engine?.widths ? 0 : settings.charges.width?.[w] || 0 })),
    images: imagesOf(p),
    views: p.kind === 'custom' ? p.engine.views || [] : [],
    colour: p.colour, material: p.material, gtin: p.gtin,
    looks: p.looks.map((l, index) => ({ index, name: l.name, plain: !!l.plain, image: l.image, alt: l.alt || undefined, active: l.active !== false })).filter((l) => l.active),
    lookPrices: priceOfLooks(p),
    build: p.engine?.build || [],
    welted: !!p.engine?.build?.includes('welt'),
    seo: p.seo,
    category: category && { key: category.key, slug: category.slug, name: category.name, singular: category.singular },
    stock: shelf.map((s) => ({ look: s.look, size: s.size, qty: Math.min(s.qty, 10) })),
    delivery: { ready: span(settings.lead.ready), custom: span(settings.lead.custom), fee: std.fee },
    materials: p.kind === 'custom' ? upperMaterials(p) : [],
    reviews: reviews.map((x) => ({ name: x.name, rating: x.rating, text: x.text, reply: x.reply, at: x.createdAt })),
    more: more.map(card),
    updatedAt: p.updatedAt,
  };
}

/** What the 3D designer needs for one product. */
r.get('/designer/:slug', async (req, res) => {
  const p = await Product.findOne({ slug: text(req.params.slug), kind: 'custom', ...live }).lean();
  if (!p) throw missing('This shoe');
  const { settings, materials, palettes, textures } = await shop();
  const featured = text(req.query.featured) && (await Featured.findOne({ key: text(req.query.featured), model: p.model, ...live }).lean());
  res.json({
    product: {
      slug: p.slug, sku: p.sku, type: p.type, name: p.name, short: p.short, nick: p.nick, price: p.price, sizes: p.sizes, widths: p.widths,
      model: p.model, engine: p.engine, limits: p.limits, looks: p.looks.map((l) => ({ name: l.name, image: l.image, active: l.active !== false, data: l.data })),
    },
    charges: settings.charges,
    materials,
    textures,
    palettes: palettes.map((x) => ({ name: x.name, colours: x.colours })),
    ...(featured ? { design: featuredDesign(p, featured) } : {}),
  });
});

r.get('/sitemap', async (req, res) => {
  const [products, categories, pages] = await Promise.all([
    Product.find({ ...live, 'seo.noindex': { $ne: true } }).lean(),
    Category.find(live).lean(),
    Page.find(live).lean(),
  ]);
  res.json({
    products: products.map((p) => ({ slug: p.slug, updatedAt: p.updatedAt, images: imagesOf(p).slice(0, 10).map((i) => i.url) })),
    categories: categories.filter((c) => !c.seo?.noindex).map((c) => ({ slug: c.slug, updatedAt: c.updatedAt })),
    pages: pages.filter((c) => !c.seo?.noindex).map((c) => ({ slug: c.slug, updatedAt: c.updatedAt })),
  });
});

/** Rows for the Google Merchant Center feed. */
r.get('/feed', async (req, res) => {
  const { settings } = await shop();
  const [products, shelf, categories] = await Promise.all([
    Product.find({ ...live, 'seo.noindex': { $ne: true } }).lean(),
    Stock.find({ qty: { $gt: 0 } }).lean(),
    Category.find().lean(),
  ]);
  const names = Object.fromEntries(categories.map((c) => [c.key, c.name]));
  const rows = [];
  for (const p of products) {
    const base = { group: p.sku, slug: p.slug, brand: settings.seller.name, description: p.seo?.description || p.description || p.line, type: p.type, category: names[p.type] || p.type, gtin: p.gtin, sizes: p.sizes };
    if (p.kind === 'standard') {
      rows.push({ ...base, id: p.sku, title: p.name, price: p.price, comparePrice: p.comparePrice, image: p.images?.[0]?.url, available: shelf.some((s) => String(s.product) === String(p._id)), colour: p.colour, material: p.material });
      continue;
    }
    p.looks.forEach((l, i) => {
      if (l.active === false || l.plain) return;
      rows.push({ ...base, id: `${p.sku}-${i}`, look: i, title: `${p.name}, ${l.name}`, price: priceDesign(p, lookDesign(p, i)).total, image: l.image, available: true, colour: l.name.replace(/ (patina|calf|grain|suede|leather).*$/i, ''), material: 'Leather' });
    });
  }
  res.json({ rows, seller: settings.seller, shipping: settings.shipping.filter((s) => s.on) });
});

r.get('/options', async (req, res) => {
  const { settings } = await shop();
  res.json({
    states: STATES,
    sizes: SHOE_SIZES,
    returnReasons: RETURN_REASONS,
    payments: [
      ...(razorpayReady() ? [{ id: 'razorpay', name: 'Pay online', note: 'UPI, cards, net banking and wallets, through Razorpay' }] : []),
      ...(settings.payments?.cod ? [{ id: 'cod', name: 'Cash on delivery', note: 'Pay the courier when the parcel arrives', max: settings.payments.codMax || null }] : []),
      ...(config.allowTestPayments ? [{ id: 'test', name: 'Test payment', note: 'No money moves. Only for trying out the shop' }] : []),
    ],
  });
});

r.post('/newsletter', async (req, res) => {
  const { email } = parse(z.object({ email: z.email('Enter a valid email address') }), req.body);
  await Subscriber.updateOne({ email: email.toLowerCase() }, { $setOnInsert: { email: email.toLowerCase() } }, { upsert: true });
  res.json({ ok: true });
});

export default r;
