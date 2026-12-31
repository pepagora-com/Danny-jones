import { Router } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { Category, Coupon, Customer, Featured, Material, MessageTemplate, Order, Page, Palette, Product, Review, Setting, Stock, Subscriber } from '../../models/index.js';
import { PARTS, SOLE } from '../../engine/design-engine.js';
import { SHOE_SIZES } from '../../lib/constants.js';
import { need } from '../../middleware/auth.js';
import { bad, conflict, missing, parse } from '../../lib/errors.js';
import { csvCell, escapeRegex, keyed, page, slugify, text, token } from '../../lib/util.js';
import { forgetShop, shop } from '../../services/settings.js';
import { lookDesign, priceDesign, cleanDesign } from '../../services/designs.js';
import { receive, savePicture } from '../../services/uploads.js';
import { record, refreshSite } from '../../services/site.js';
import { erasePerson, exportPerson } from '../../services/privacy.js';
import { checkOwnMaterial, CONTENT_PICTURES, keepFirst, PICTURE_URL } from './media.js';
import { MAX_MESHES, MODEL_URL, modelExists } from '../../services/model3d.js';
import { REFUND_LIMIT } from './orders.js';

const r = Router();
const id = (v) => {
  if (!mongoose.isValidObjectId(v)) throw missing();
  return v;
};

/** Categories, products and pages share one address space. */
async function slugFree(slug, self) {
  if (['admin', 'api', 'bag', 'checkout', 'account', 'order', 'studio', 'search', 'track', 'uploads', 'internal', 'engine', 'images', 'feeds'].includes(slug)) throw bad('This address is kept for the shop itself.', { slug: 'Choose another' });
  for (const M of [Category, Product, Page]) {
    const hit = await M.findOne({ slug }).select('_id').lean();
    if (hit && String(hit._id) !== String(self)) throw bad('Another page already uses this address.', { slug: 'Already in use' });
  }
}

/* A small set of routes for each plain collection */
function crud(path, M, { right, tag, name, sort = 'order', key = 'name', prepare, find = {}, noCreate, noDelete }) {
  r.get(path, need(right), async (req, res) => res.json({ rows: await M.find(find).sort(sort).limit(1000).lean() }));
  const strip = ({ _id, createdAt, updatedAt, __v, used, ...body }) => body;
  const save = async (req, res) => {
    const body = strip(req.body || {});
    const row = req.params.id ? await M.findById(id(req.params.id)) : new M();
    if (!row) throw missing(name);
    if (prepare) await prepare(body, row);
    row.set(body);
    await row.save();
    forgetShop();
    record(req, `${req.params.id ? 'Changed' : 'Added'} ${name.toLowerCase()}`, row[key]);
    if (tag) await refreshSite(tag);
    res.status(req.params.id ? 200 : 201).json({ row });
  };
  if (!noCreate) r.post(path, need(right), save);
  r.put(`${path}/:id`, need(right), save);
  if (!noDelete)
    r.delete(`${path}/:id`, need(right), async (req, res) => {
      const row = await M.findByIdAndDelete(id(req.params.id));
      if (!row) throw missing(name);
      forgetShop();
      record(req, `Deleted ${name.toLowerCase()}`, row[key]);
      if (tag) await refreshSite(tag);
      res.json({ ok: true });
    });
}

crud('/categories', Category, {
  right: 'shoes', tag: ['catalog', 'site'], name: 'Category',
  prepare: async (b, row) => {
    b.slug = slugify(b.slug || b.name);
    b.key = row.key || slugify(b.key || b.name);
    await slugFree(b.slug, row._id);
  },
  noDelete: true,
});
r.delete('/categories/:id', need('shoes'), async (req, res) => {
  const c = await Category.findById(id(req.params.id));
  if (!c) throw missing('This category');
  const n = await Product.countDocuments({ type: c.key });
  if (n) throw conflict(`${n} products are in this category. Move them first, or hide the category.`);
  await c.deleteOne();
  record(req, 'Deleted category', c.name);
  await refreshSite(['catalog', 'site']);
  res.json({ ok: true });
});
crud('/materials', Material, {
  right: 'shoes', tag: 'catalog', name: 'Material', noCreate: true, noDelete: true, find: { removed: { $ne: true } },
  prepare: (b, row) => {
    // The shop's own materials are made and removed in media.js
    for (const k of ['own', 'texture', 'removed']) delete b[k];
    if (row.own) checkOwnMaterial(b);
    else for (const k of ['base', 'scale']) delete b[k];
    b.key = row.key;
  },
});
crud('/palettes', Palette, { right: 'shoes', tag: 'catalog', name: 'Colour set' });
crud('/coupons', Coupon, {
  right: 'shoes', name: 'Coupon', key: 'code', sort: '-createdAt',
  prepare: (b) => {
    if (b.type === 'percent' && !(b.value > 0 && b.value <= 100)) throw bad('A percentage is between 1 and 100.', { value: '1 to 100' });
    for (const k of ['starts', 'ends', 'limit', 'maxOff']) if (b[k] === '') b[k] = null;
  },
});
crud('/pages', Page, {
  right: 'content', tag: ['catalog', 'site'], name: 'Page', key: 'slug', sort: 'key title',
  prepare: async (b, row) => {
    delete b.key;
    if (row.key === 'home') b.slug = '';
    else {
      b.slug = slugify(b.slug || b.title);
      if (!b.slug) throw bad('Give the page an address.', { slug: 'Needed' });
      await slugFree(b.slug, row._id);
    }
  },
  noDelete: true,
});
r.delete('/pages/:id', need('content'), async (req, res) => {
  const p = await Page.findById(id(req.params.id));
  if (!p) throw missing('This page');
  if (p.key) throw bad('This page belongs to the shop and cannot be deleted.');
  await p.deleteOne();
  record(req, 'Deleted page', p.slug);
  await refreshSite(['catalog', 'site']);
  res.json({ ok: true });
});
crud('/templates', MessageTemplate, { right: 'content', name: 'Message', sort: 'createdAt', noCreate: true, noDelete: true, prepare: (b, row) => { b.key = row.key; } });
crud('/featured', Featured, {
  right: 'content', tag: 'catalog', name: 'Featured design',
  prepare: async (b, row) => {
    b.key = row.key || slugify(b.key || b.name) + '-' + Date.now().toString(36);
    const p = await Product.findOne({ model: b.model || row.model, kind: 'custom' }).lean();
    if (!p) throw bad('Choose a shoe.');
    if (b.design) {
      await shop();
      const d = cleanDesign(p, { ...b.design, look: b.look ?? row.look });
      b.design = { parts: d.parts, build: d.build, patina: d.patina };
    }
    if (b.image !== undefined && !row.isNew) await keepFirst(`featured:${row.key}`, row.image, b.image);
  },
});

/* ---------------- Products ---------------- */

const slim = (p) => ({ _id: p._id, slug: p.slug, sku: p.sku, kind: p.kind, name: p.name, type: p.type, price: p.price, active: p.active, order: p.order, bestSeller: p.bestSeller, fresh: p.fresh, image: p.images?.[0]?.url || p.looks?.[0]?.image, looks: p.looks?.length || 0 });
r.get('/products', need('shoes', 'stock', 'content'), async (req, res) => {
  const f = {};
  if (text(req.query.type)) f.type = text(req.query.type);
  if (text(req.query.q)) {
    const re = new RegExp(escapeRegex(text(req.query.q)), 'i');
    f.$or = [{ name: re }, { sku: re }, { slug: re }];
  }
  res.json({ rows: (await Product.find(f).sort('order').limit(1000).lean()).map(slim) });
});
r.get('/products/:id', need('shoes', 'stock'), async (req, res) => {
  const p = await Product.findById(id(req.params.id)).lean();
  if (!p) throw missing('This product');
  await shop();
  const stock = await Stock.find({ product: p._id }).lean();
  res.json({ product: p, stock, lookPrices: p.kind === 'custom' ? p.looks.map((l, i) => priceDesign(p, lookDesign(p, i)).total) : [] });
});

const seoSchema = z.object({
  title: z.string().trim().max(120).default(''), description: z.string().trim().max(320).default(''), h1: z.string().trim().max(120).default(''), keyword: z.string().trim().max(100).default(''),
  about: z.string().trim().max(3000).default(''), wear: z.string().trim().max(3000).default(''), image: z.string().max(300).nullish(), noindex: z.boolean().default(false),
  more: z.array(z.string().max(100)).max(20).default([]), qa: z.array(z.object({ q: z.string().trim().min(1).max(200), a: z.string().trim().min(1).max(1500) })).max(20).default([]),
});
const num = z.number().min(0).nullish();
const productSchema = z.object({
  name: z.string().trim().min(2, 'Enter a name').max(150), short: z.string().trim().max(100).optional(), nick: z.string().trim().max(100).optional(),
  sku: z.string().trim().min(2, 'Enter a product number').max(40), slug: z.string().max(80).default(''), type: z.string().min(1, 'Choose a category').max(40), categories: z.array(z.string().max(40)).max(20).default([]),
  line: z.string().trim().max(200).default(''), description: z.string().trim().max(5000).default(''), price: z.number('Enter a price').min(0), comparePrice: num, hsn: z.string().max(12).nullish(), taxRate: num,
  gtin: z.string().trim().regex(/^(\d{8}|\d{12,14})$/, 'A GTIN has 8, 12, 13 or 14 digits').nullish().or(z.literal('')), colour: z.string().max(60).nullish(), material: z.string().max(100).nullish(),
  sizes: z.array(z.union([z.number(), z.string().max(20)])).max(60).default([]), widths: z.array(z.string().max(4)).max(6).default([]),
  images: z.array(z.object({ url: z.string().regex(/^\/(images|uploads)\/[\w./-]+$/), alt: z.string().max(200).default('') })).max(20).default([]),
  looks: z.array(z.object({ name: z.string().trim().min(1, 'Name every look').max(60), image: z.string().max(300).default(''), active: z.boolean().default(true) })).optional(),
  bestSeller: z.boolean().default(false), fresh: z.boolean().default(false), active: z.boolean().default(true), order: z.number().default(100), seo: seoSchema.default({}),
});

/** Which mesh of an uploaded 3D file is which part of the shoe, and in which colour it starts. */
const fileSchema = z.object({
  url: z.string().regex(MODEL_URL, 'Upload the 3D file first'),
  turn: z.array(z.number().min(-360).max(360)).length(3).default([0, 0, 0]),
  map: z.array(z.tuple([z.string().min(1).max(150), z.string().max(40).refine((p) => p === '' || Object.hasOwn(PARTS, p), 'Unknown part')])).min(1).max(MAX_MESHES)
    .refine((m) => m.some((x) => x[1]), 'Match at least one piece to a part of the shoe'),
  cols: z.record(z.string(), z.string().regex(/^#[0-9a-f]{6}$/i)).default({}),
  fam: z.enum(['dress', 'sneaker']),
});
async function engineOf(given, old = {}) {
  const { url, turn, map, cols, fam } = parse(fileSchema, given);
  if (!(await modelExists(url))) throw bad('The 3D file is no longer here. Upload it again.');
  const parts = new Set(map.map((x) => x[1]).filter(Boolean));
  return {
    ...old, fam, labels: old.labels || {}, file: { url, turn, map },
    cols: Object.fromEntries(Object.entries(cols).filter(([k]) => parts.has(k))),
    build: SOLE.some((p) => parts.has(p)) ? ['tone'] : [],
  };
}

async function checked(body, row) {
  const d = parse(productSchema, body);
  d.slug = slugify(d.slug || d.name);
  await slugFree(d.slug, row?._id);
  if (!(await Category.exists({ key: d.type }))) throw bad('Choose a category.', { type: 'Unknown' });
  for (const k of ['comparePrice', 'taxRate', 'gtin', 'hsn']) if (d[k] === '' || d[k] === null) d[k] = undefined;
  if (d.comparePrice && d.comparePrice <= d.price) throw bad('The old price must be higher than the price.', { comparePrice: 'Higher than the price' });
  return d;
}
r.post('/products', need('shoes'), async (req, res) => {
  const d = await checked(req.body);
  delete d.looks;
  // A new custom shoe starts as a copy of one that has a 3D model
  let from = {};
  if (req.body.copyOf) {
    const base = await Product.findById(id(req.body.copyOf)).lean();
    if (!base || base.kind !== 'custom') throw bad('Choose the shoe to copy.');
    from = { kind: 'custom', model: base.model, engine: base.engine, limits: base.limits, looks: base.looks };
  } else if (req.body.model3d) {
    const engine = await engineOf(req.body.model3d);
    const image = PICTURE_URL.test(req.body.model3d.image) ? req.body.model3d.image : '';
    from = { kind: 'custom', model: `own-${token(6)}`, engine, limits: {}, looks: [{ name: 'Standard', plain: false, image, active: true, data: { n: 'Standard', r: {} } }] };
    if (!d.sizes.length) d.sizes = (await Product.findOne({ kind: 'custom', type: d.type }).select('sizes').lean())?.sizes || SHOE_SIZES.map((s) => s[0]);
  } else from = { kind: 'standard' };
  const p = await Product.create({ ...d, ...from });
  record(req, 'Added product', p.name);
  await refreshSite(['catalog', 'site']);
  res.status(201).json({ id: p.id });
});
r.put('/products/:id', need('shoes'), async (req, res) => {
  const p = await Product.findById(id(req.params.id));
  if (!p) throw missing('This product');
  const { looks, ...d } = await checked(req.body, p);
  const before = { price: p.price, active: p.active };
  if (looks && looks.length === p.looks.length) {
    for (const [i, l] of p.looks.entries()) await keepFirst(`look:${p.id}:${i}`, l.image, looks[i].image);
    // Names, pictures and visibility only: designs and orders refer to looks by position
    p.looks = p.looks.map((l, i) => ({ ...l.toObject(), name: looks[i].name, image: looks[i].image, active: looks[i].active, data: { ...l.data, n: looks[i].name } }));
    if (!p.looks.some((l) => l.active)) throw bad('Keep at least one look visible.');
  }
  p.set(d);
  for (const k of ['comparePrice', 'taxRate', 'gtin', 'hsn']) if (d[k] === undefined) p.set(k, undefined);
  await p.save();
  record(req, 'Changed product', p.name, before.price !== p.price ? { price: [before.price, p.price] } : undefined);
  await refreshSite(['catalog', 'site']);
  res.json({ ok: true });
});
r.put('/products/:id/model', need('shoes'), async (req, res) => {
  const p = await Product.findById(id(req.params.id));
  if (!p) throw missing('This product');
  if (!p.engine?.file) throw bad('This product uses a 3D model that belongs to the shop. Add a shoe from a 3D file instead.');
  p.engine = await engineOf(req.body, p.engine);
  await p.save();
  record(req, 'Changed 3D model', p.name);
  await refreshSite('catalog');
  res.json({ ok: true });
});
r.delete('/products/:id', need('shoes'), async (req, res) => {
  const p = await Product.findById(id(req.params.id));
  if (!p) throw missing('This product');
  if (await Order.exists({ 'items.product': p._id })) throw conflict('This product is part of orders. Hide it instead of deleting it.');
  await Promise.all([p.deleteOne(), Stock.deleteMany({ product: p._id })]);
  record(req, 'Deleted product', p.name);
  await refreshSite(['catalog', 'site']);
  res.json({ ok: true });
});

/* ---------------- Stock ---------------- */
r.get('/stock', need('stock', 'shoes'), async (req, res) => {
  const [products, rows] = await Promise.all([Product.find().sort('order').select('name sku kind type sizes looks.name looks.image images active').lean(), Stock.find().lean()]);
  res.json({ products, rows });
});
r.put('/stock', need('stock'), async (req, res) => {
  const d = parse(z.object({ product: z.string(), rows: z.array(z.object({ look: z.number().int().min(0).default(0), size: z.union([z.string(), z.number()]).transform(String), qty: z.number().int().min(0).max(100000), low: z.number().int().min(0).max(100000).default(0), was: z.number().int().optional() })).max(2000) }), req.body);
  const p = await Product.findById(id(d.product)).lean();
  if (!p) throw missing('This product');
  const clash = [];
  for (const x of d.rows) {
    const key = { product: p._id, look: x.look, size: x.size };
    // Add the difference, so a pair sold while the page was open is not lost
    if (x.was != null) {
      const done = await Stock.updateOne({ ...key, qty: { $gte: Math.max(0, x.was - x.qty) } }, { $inc: { qty: x.qty - x.was }, $set: { low: x.low } }, { upsert: x.was === 0 }).catch((e) => {
        if (e.code === 11000) return { modifiedCount: 0 };
        throw e;
      });
      if (!done.modifiedCount && !done.upsertedCount && !done.matchedCount) clash.push(`${x.size}`);
    } else await Stock.updateOne(key, { $set: { qty: x.qty, low: x.low } }, { upsert: true });
  }
  record(req, 'Changed stock', p.name, { rows: d.rows.length });
  await refreshSite('catalog');
  if (clash.length) throw conflict(`Some pairs were sold in the meantime (size ${clash.join(', ')}). Load the page again.`);
  res.json({ ok: true });
});

/* ---------------- Pictures ---------------- */
r.post('/pictures', need('shoes', 'content'), async (req, res) => {
  await new Promise((ok, no) => receive(req, res, (e) => (e ? no(bad('This picture is over 12 MB or could not be read.')) : ok())));
  res.status(201).json(await savePicture(req.file, 'shop', 2000));
});

/* ---------------- Settings and texts ---------------- */
const SETTINGS = {
  seller: z.object({ name: z.string().min(1), address: z.string(), street: z.string().optional(), city: z.string().optional(), pin: z.string().optional(), state: z.string().min(1), gstin: z.string().default(''), email: z.email().or(z.literal('')), phone: z.string().default(''), whatsapp: z.string().default(''), insta: z.string().default(''), facebook: z.string().default('') }),
  tax: z.object({ mode: z.enum(['inclusive', 'exclusive']), low: z.number().min(0).max(50), high: z.number().min(0).max(50), limit: z.number().min(0), belt: z.number().min(0).max(50).nullish().transform((v) => v ?? undefined), hsn: z.string() }),
  lead: z.object({ custom: z.tuple([z.number().int().min(0), z.number().int().min(0)]), ready: z.tuple([z.number().int().min(0), z.number().int().min(0)]) }),
  shipping: z.array(z.object({ id: z.string().regex(/^[a-z0-9-]+$/), name: z.string().min(1), fee: z.number().min(0), freeOver: z.number().min(0).nullish(), days: z.tuple([z.number().int().min(0), z.number().int().min(0)]), on: z.boolean() })).min(1),
  couriers: z.array(z.object({ id: z.string(), name: z.string().min(1), url: z.string().default(''), on: z.boolean() }).loose()),
  teams: z.array(z.object({ id: z.string(), name: z.string().min(1), lead: z.string().default('') })),
  returns: z.object({ on: z.boolean(), days: z.number().int().min(0).max(90), text: z.string() }),
  promo: z.object({ on: z.boolean(), text: z.string().max(200) }),
  payments: z.object({ cod: z.boolean(), codMax: z.number().min(0).nullish(), refundLimit: z.number().min(0).max(1e7).default(REFUND_LIMIT) }),
  seo: z.object({ googleVerification: z.string().max(200).default(''), gtmId: z.string().regex(/^(GTM-[A-Z0-9]+)?$/, 'Looks like GTM-XXXXXXX').default(''), gaId: z.string().regex(/^(G-[A-Z0-9]+)?$/, 'Looks like G-XXXXXXX').default('') }),
  stageDays: z.record(z.string(), z.number().min(0).max(365)),
  invoice: z.object({ prefix: z.string().regex(/^[A-Z0-9]{1,6}$/, '1 to 6 capital letters or digits'), start: z.number().int().min(1) }),
};
r.get('/settings', need('admin'), async (req, res) => {
  const { settings } = await shop();
  res.json({ settings: Object.fromEntries(Object.keys(SETTINGS).map((k) => [k, settings[k]])) });
});
r.put('/settings/:key', need('admin'), async (req, res) => {
  const key = text(req.params.key);
  if (!Object.hasOwn(SETTINGS, key)) throw missing('This setting');
  const value = parse(SETTINGS[key], req.body.value);
  await Setting.updateOne({ _id: key }, { $set: { value } }, { upsert: true });
  forgetShop();
  record(req, 'Changed settings', key);
  await refreshSite(['site', 'catalog']);
  res.json({ ok: true });
});
r.get('/charges', need('shoes'), async (req, res) => res.json({ charges: (await shop()).settings.charges }));
r.put('/charges', need('shoes'), async (req, res) => {
  const amounts = z.record(z.string(), z.union([z.number().min(0).max(1e6), z.record(z.string(), z.number().min(0).max(1e6))]));
  const now = (await shop()).settings.charges;
  const given = parse(amounts, req.body.charges);
  const value = {};
  for (const [k, v] of Object.entries(now)) value[k] = typeof v === 'object' ? { ...v, ...(typeof given[k] === 'object' ? given[k] : {}) } : typeof given[k] === 'number' ? given[k] : v;
  await Setting.updateOne({ _id: 'charges' }, { $set: { value } });
  forgetShop();
  record(req, 'Changed extra prices', 'charges');
  await refreshSite('catalog');
  res.json({ ok: true });
});
r.get('/content', need('content'), async (req, res) => res.json({ content: (await shop()).settings.content }));
r.put('/content', need('content'), async (req, res) => {
  const value = parse(z.record(z.string().max(30), z.record(z.string().max(30), z.record(z.string().max(30), z.string().max(3000)))), req.body.content);
  const { settings } = await shop();
  for (const [page, section, key] of CONTENT_PICTURES) await keepFirst(`content:${page}:${section}:${key}`, settings.content?.[page]?.[section]?.[key], value[page]?.[section]?.[key]);
  await Setting.updateOne({ _id: 'content' }, { $set: { value } }, { upsert: true });
  forgetShop();
  record(req, 'Changed texts', 'content');
  await refreshSite(['site', 'catalog']);
  res.json({ ok: true });
});

/* ---------------- Customers and reviews ---------------- */
r.get('/customers', need('people'), async (req, res) => {
  const { limit, skip, number } = page(req.query, 30);
  const contact = req.can('contact');
  const words = text(req.query.q, 80);
  const re = words && new RegExp(escapeRegex(words), 'i');
  // People who ordered as guests count too, so the list is built from orders and accounts
  const rows = await Order.aggregate([
    { $group: { _id: '$customer.email', name: { $last: '$customer.name' }, phone: { $last: '$customer.phone' }, city: { $last: '$shipTo.city' }, orders: { $sum: 1 }, spent: { $sum: { $cond: [{ $in: ['$payment.status', ['paid', 'partly-refunded']] }, { $subtract: ['$totals.total', '$payment.refunded'] }, 0] } }, last: { $max: '$createdAt' } } },
    { $unionWith: { coll: 'customers', pipeline: [{ $project: { _id: '$email', name: 1, phone: 1, account: { $literal: true }, blocked: 1, joined: '$createdAt' } }] } },
    { $group: { _id: '$_id', name: { $max: '$name' }, phone: { $max: '$phone' }, city: { $max: '$city' }, orders: { $sum: '$orders' }, spent: { $sum: '$spent' }, last: { $max: '$last' }, account: { $max: '$account' }, blocked: { $max: '$blocked' }, joined: { $max: '$joined' } } },
    ...(re ? [{ $match: { $or: [{ name: re }, ...(contact ? [{ _id: re }, { phone: re }] : [])] } }] : []),
    { $sort: { last: -1, joined: -1, _id: 1 } },
    { $facet: { rows: [{ $skip: skip }, { $limit: limit }], total: [{ $count: 'n' }] } },
  ]);
  const total = rows[0].total[0]?.n || 0;
  if (contact) record(req, 'Looked at the customer list', words ? 'search' : 'all', { page: number });
  res.json({ rows: rows[0].rows.map(({ _id, phone, spent, ...c }) => ({ ...c, ...(contact ? { email: _id, phone } : {}), ...(req.can('money') ? { spent } : {}) })), total, page: number, pages: Math.ceil(total / limit) });
});
r.get('/customers/:email', need('contact'), async (req, res) => {
  const email = text(req.params.email).toLowerCase();
  const [account, orders] = await Promise.all([Customer.findOne({ email }).lean(), Order.find({ 'customer.email': email }).sort('-createdAt').limit(100).select('number createdAt status totals.total payment.status items.name').lean()]);
  if (!account && !orders.length) throw missing('This customer');
  if (!req.can('money')) orders.forEach((o) => delete o.totals);
  record(req, 'Opened a customer', email);
  res.json({ email, account: account && { name: account.name, phone: account.phone, addresses: account.addresses, note: account.note, blocked: account.blocked, joined: account.createdAt }, orders });
});
/* Requests of a customer about their data */
r.get('/customers/:email/export', need('admin'), async (req, res) => {
  const email = text(req.params.email).toLowerCase();
  const data = await exportPerson({ email });
  record(req, 'Exported the data of a customer', email);
  res.attachment('customer-data.json').json(data);
});
r.post('/customers/:email/erase', need('admin'), async (req, res) => {
  const email = text(req.params.email).toLowerCase();
  const done = await erasePerson(email);
  record(req, 'Erased a customer', keyed(email).slice(0, 12), done);
  res.json(done);
});
r.patch('/customers/:email', need('contact'), async (req, res) => {
  const d = parse(z.object({ note: z.string().max(2000).optional(), blocked: z.boolean().optional() }), req.body);
  if (!req.can('people')) throw missing();
  const c = await Customer.findOneAndUpdate({ email: text(req.params.email).toLowerCase() }, { $set: d });
  if (!c) throw missing('This account');
  record(req, 'Changed customer', c.email, d.blocked != null ? { blocked: d.blocked } : undefined);
  res.json({ ok: true });
});

r.get('/reviews', need('people'), async (req, res) => res.json({ rows: await Review.find(text(req.query.status) ? { status: text(req.query.status) } : {}).sort('-createdAt').limit(300).populate('product', 'name slug').lean() }));
r.put('/reviews/:id', need('people'), async (req, res) => {
  const d = parse(z.object({ status: z.enum(['waiting', 'shown', 'hidden']), reply: z.string().trim().max(1000).default('') }), req.body);
  const x = await Review.findByIdAndUpdate(id(req.params.id), { $set: d }, { returnDocument: 'after' });
  if (!x) throw missing('This review');
  const [sum] = await Review.aggregate([{ $match: { product: x.product, status: 'shown' } }, { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } }]);
  await Product.updateOne({ _id: x.product }, { rating: { average: Math.round((sum?.average || 0) * 10) / 10, count: sum?.count || 0 } });
  record(req, 'Changed a review', x.name, { status: x.status });
  await refreshSite('catalog');
  res.json({ ok: true });
});
r.get('/subscribers.csv', need('contact'), async (req, res) => {
  const rows = await Subscriber.find().sort('-createdAt').lean();
  record(req, 'Downloaded the newsletter list', `${rows.length} addresses`);
  res.type('text/csv').attachment('subscribers.csv').send(['Email,Date', ...rows.map((s) => [s.email, s.createdAt.toISOString().slice(0, 10)].map(csvCell).join(','))].join('\r\n'));
});

export default r;
