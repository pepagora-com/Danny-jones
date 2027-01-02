import mongoose from 'mongoose';

const { Schema, model } = mongoose;
const { Mixed, ObjectId } = Schema.Types;
const opts = { timestamps: true, minimize: false };

const seo = {
  title: String,
  description: String,
  h1: String,
  keyword: String,
  more: [String],
  about: String,
  wear: String,
  qa: [{ _id: false, q: String, a: String }],
  image: String,
  noindex: { type: Boolean, default: false },
};

/* ---------------- Catalogue ---------------- */

/**
 * kind "custom": opens in the 3D designer. `model` names the 3D mesh in
 * /engine/models, `engine` holds its designer settings, each look is a finished
 * starting design.
 * kind "standard": an ordinary product (shoe care, laces) with pictures and stock.
 */
const product = new Schema(
  {
    slug: { type: String, required: true, unique: true, match: /^[a-z0-9]+(-[a-z0-9]+)*$/ },
    sku: { type: String, required: true, unique: true, trim: true },
    kind: { type: String, enum: ['custom', 'standard'], default: 'custom' },
    name: { type: String, required: true, trim: true, maxlength: 150 },
    short: String,
    nick: String,
    type: { type: String, required: true, index: true },
    categories: [String],
    line: { type: String, maxlength: 200 },
    description: { type: String, maxlength: 5000 },
    price: { type: Number, required: true, min: 0 },
    comparePrice: { type: Number, min: 0 },
    hsn: String,
    taxRate: { type: Number, min: 0, max: 50 },
    gtin: String,
    colour: String,
    material: String,
    sizes: [Mixed],
    widths: [String],
    images: [{ _id: false, url: String, alt: String }],
    model: String,
    engine: { type: Mixed, default: {} },
    limits: { type: Mixed, default: {} },
    looks: [{ _id: false, name: String, plain: Boolean, image: String, alt: String, active: { type: Boolean, default: true }, data: Mixed }],
    bestSeller: { type: Boolean, default: false, index: true },
    fresh: { type: Boolean, default: false, index: true },
    order: { type: Number, default: 100 },
    active: { type: Boolean, default: true, index: true },
    rating: { average: { type: Number, default: 0 }, count: { type: Number, default: 0 } },
    seo,
  },
  opts,
);
product.index({ name: 'text', nick: 'text', line: 'text', description: 'text', 'seo.keyword': 'text' });

const category = new Schema(
  {
    key: { type: String, required: true, unique: true, match: /^[a-z0-9-]+$/ },
    slug: { type: String, required: true, unique: true, match: /^[a-z0-9]+(-[a-z0-9]+)*$/ },
    name: { type: String, required: true },
    singular: String,
    image: String,
    order: { type: Number, default: 100 },
    active: { type: Boolean, default: true },
    seo,
  },
  opts,
);

const material = new Schema(
  {
    key: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    note: String,
    charge: { type: Number, default: 0, min: 0 },
    grains: [{ _id: false, key: String, name: String, charge: { type: Number, default: 0, min: 0 } }],
    active: { type: Boolean, default: true },
    order: Number,
    /** A material of the shop itself: a repeating picture on top of a base material */
    own: { type: Boolean, default: false },
    base: String,
    texture: String,
    scale: { type: Number, min: 0.1, max: 2 },
    /** Taken out of the shop, kept for the orders that use it */
    removed: { type: Boolean, default: false },
  },
  opts,
);

/** Uploads of the shop: patterns for the 3D designer, and pictures kept ready for the website. */
const picture = new Schema(
  {
    kind: { type: String, enum: ['texture', 'library'], required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    url: { type: String, required: true },
    width: Number,
    height: Number,
    removed: { type: Boolean, default: false },
  },
  opts,
);

const palette = new Schema(
  {
    name: { type: String, required: true, unique: true },
    order: Number,
    colours: [{ _id: false, name: String, hex: { type: String, match: /^#[0-9a-f]{6}$/i }, metal: Boolean }],
  },
  opts,
);

const featured = new Schema(
  {
    key: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    model: { type: String, required: true },
    look: { type: Number, default: 0 },
    design: Mixed,
    tags: [String],
    image: String,
    alt: String,
    order: Number,
    active: { type: Boolean, default: true },
  },
  opts,
);

/** Pairs on the shelf. A made to order product without a row is simply made. */
const stock = new Schema(
  {
    product: { type: ObjectId, ref: 'Product', required: true },
    look: { type: Number, default: 0 },
    size: { type: String, default: '' },
    qty: { type: Number, default: 0, min: 0 },
    low: { type: Number, default: 0, min: 0 },
  },
  opts,
);
stock.index({ product: 1, look: 1, size: 1 }, { unique: true });

/* ---------------- Content and settings ---------------- */

/** key is set for the built in pages (home, shop, ready, design). */
const pageSchema = new Schema(
  {
    key: { type: String, unique: true, sparse: true },
    slug: { type: String, unique: true, match: /^$|^[a-z0-9]+(-[a-z0-9]+)*$/ },
    title: String,
    body: { type: String, maxlength: 60000 },
    footer: { type: Boolean, default: false },
    active: { type: Boolean, default: true },
    seo,
  },
  { ...opts, collection: 'pages' },
);

const setting = new Schema({ _id: String, value: Mixed }, opts);

const messageTemplate = new Schema(
  { key: { type: String, unique: true, required: true }, name: String, subject: String, body: String, active: { type: Boolean, default: true } },
  opts,
);

const coupon = new Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, match: /^[A-Z0-9_-]{3,30}$/ },
    type: { type: String, enum: ['percent', 'amount'], default: 'percent' },
    value: { type: Number, required: true, min: 0 },
    min: { type: Number, default: 0, min: 0 },
    maxOff: { type: Number, min: 0 },
    starts: Date,
    ends: Date,
    limit: { type: Number, min: 0 },
    used: { type: Number, default: 0 },
    active: { type: Boolean, default: true },
  },
  opts,
);

/* ---------------- People ---------------- */

const address = {
  name: String,
  phone: String,
  line1: String,
  line2: String,
  city: String,
  state: String,
  pin: String,
};

const customer = new Schema(
  {
    name: { type: String, required: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: String,
    password: { type: String, select: false },
    session: { type: Number, default: 0 },
    /** false until the link in the email was used; missing on accounts from before */
    verified: Boolean,
    confirm: { type: { _id: false, hash: String, until: Date }, select: false },
    addresses: [{ ...address, main: Boolean }],
    wishlist: [{ _id: false, product: { type: ObjectId, ref: 'Product' }, look: Number }],
    news: { type: Boolean, default: false },
    note: String,
    blocked: { type: Boolean, default: false },
    reset: { type: { _id: false, hash: String, until: Date }, select: false },
  },
  opts,
);

const staff = new Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, select: false },
    role: { type: String, required: true },
    active: { type: Boolean, default: true },
    session: { type: Number, default: 0 },
    mustChange: { type: Boolean, default: false },
    /** Codes of an authenticator app; the secrets are encrypted */
    twoStep: { type: Boolean, default: false },
    two: { type: { _id: false, secret: String, next: String, last: Number, recovery: [String] }, select: false },
    lastSeen: Date,
  },
  opts,
);

const design = new Schema(
  {
    code: { type: String, unique: true, required: true },
    customer: { type: ObjectId, ref: 'Customer', index: true },
    product: { type: ObjectId, ref: 'Product', required: true },
    name: { type: String, maxlength: 60 },
    design: { type: Mixed, required: true },
    image: String,
    /** A design made for an order in the Shopify shop. These are kept, because the order only holds their code */
    shopify: {
      type: { _id: false, product: String, variant: String, size: String, width: String, note: String, pictures: [{ _id: false, view: String, url: String, file: String }] },
    },
  },
  opts,
);

const review = new Schema(
  {
    product: { type: ObjectId, ref: 'Product', required: true, index: true },
    customer: { type: ObjectId, ref: 'Customer', required: true },
    order: { type: ObjectId, ref: 'Order', required: true },
    name: String,
    rating: { type: Number, min: 1, max: 5, required: true },
    text: { type: String, maxlength: 2000 },
    status: { type: String, enum: ['waiting', 'shown', 'hidden'], default: 'waiting', index: true },
    reply: String,
  },
  opts,
);
review.index({ product: 1, customer: 1, order: 1 }, { unique: true });

const subscriber = new Schema({ email: { type: String, unique: true, lowercase: true, trim: true } }, opts);

/* ---------------- Orders ---------------- */

const step = { status: String, at: { type: Date, default: Date.now }, by: String, note: String };

const order = new Schema(
  {
    number: { type: String, unique: true, required: true },
    idempotencyKey: { type: String, unique: true, sparse: true },
    accessKey: { type: String, required: true, select: false },
    code: { type: { _id: false, hash: String, until: Date, tries: Number }, select: false },
    visitor: { type: String, select: false, index: true },
    customerId: { type: ObjectId, ref: 'Customer', index: true },
    customer: { name: String, email: { type: String, lowercase: true, index: true }, phone: String },
    shipTo: address,
    billTo: { ...address, gstin: String },
    items: [
      {
        product: { type: ObjectId, ref: 'Product' },
        sku: String,
        slug: String,
        kind: String,
        type: { type: String },
        name: String,
        option: String,
        lookName: String,
        look: Number,
        size: String,
        sizeText: String,
        width: String,
        widthText: String,
        qty: Number,
        unitPrice: Number,
        lineTotal: Number,
        taxable: Number,
        tax: Number,
        taxRate: Number,
        hsn: String,
        breakdown: Mixed,
        design: Mixed,
        customised: Boolean,
        fromStock: { type: Number, default: 0 },
        image: String,
        note: String,
      },
    ],
    totals: {
      sub: Number,
      discount: Number,
      shipping: Number,
      tax: Number,
      cgst: Number,
      sgst: Number,
      igst: Number,
      rates: Mixed,
      inclusive: Boolean,
      shippingTaxRate: Number,
      total: Number,
    },
    coupon: { code: String, off: Number },
    delivery: { id: String, name: String, days: [Number] },
    eta: { from: Date, to: Date },
    status: { type: String, default: 'received', index: true },
    history: [step],
    team: String,
    payment: {
      method: { type: String, enum: ['razorpay', 'cod', 'test', 'manual'] },
      status: { type: String, enum: ['pending', 'paid', 'failed', 'partly-refunded', 'refunded'], default: 'pending', index: true },
      reference: String,
      paidAt: Date,
      amount: Number,
      gatewayOrderId: { type: String, index: true, sparse: true },
      gatewayPaymentId: String,
      attempts: [{ _id: false, at: Date, ok: Boolean, reference: String, note: String }],
      refunds: [{ at: Date, amount: Number, reference: String, reason: String, by: String, status: String }],
      refunded: { type: Number, default: 0 },
    },
    /** Refunds that wait for a second person */
    refundRequests: [{ at: { type: Date, default: Date.now }, amount: Number, reason: String, reference: String, by: String, byId: ObjectId, status: { type: String, default: 'waiting' }, decidedBy: String }],
    shipment: {
      courier: String,
      tracking: String,
      url: String,
      weight: Number,
      boxes: Number,
      status: String,
      history: [step],
    },
    returns: [
      {
        kind: { type: String, enum: ['return', 'exchange', 'repair'], default: 'return' },
        reason: String,
        text: String,
        items: [{ _id: false, item: ObjectId, qty: Number }],
        status: { type: String, default: 'asked' },
        history: [step],
        at: { type: Date, default: Date.now },
      },
    ],
    notes: [{ text: String, by: String, at: { type: Date, default: Date.now } }],
    invoice: { number: { type: String }, date: Date },
    /** Work that must happen once: 'stock' given back, 'coupon' given back */
    released: [String],
  },
  { ...opts, optimisticConcurrency: true },
);
order.index({ createdAt: -1 });
order.index({ status: 1, createdAt: -1 });
order.index({ 'returns.status': 1 });
order.index({ 'invoice.number': 1 }, { unique: true, partialFilterExpression: { 'invoice.number': { $type: 'string' } } });

const counter = new Schema({ _id: String, seq: { type: Number, default: 0 } });

const outbox = new Schema(
  { order: { type: ObjectId, ref: 'Order', index: true }, number: String, event: String, to: String, subject: String, body: String, status: { type: String, default: 'logged' }, error: String, by: String },
  opts,
);
const audit = new Schema(
  { by: String, staff: ObjectId, action: String, target: String, detail: Mixed, ip: String },
  opts,
);
audit.index({ createdAt: -1 });

/** Counters for lib/guard.js; MongoDB removes them when their time is over. */
const throttle = new Schema({ _id: String, n: Number, until: Date });
throttle.index({ until: 1 }, { expireAfterSeconds: 0 });
/** Sessions that were signed out before their time. */
const revoked = new Schema({ _id: String, until: Date });
revoked.index({ until: 1 }, { expireAfterSeconds: 0 });

export const Product = model('Product', product);
export const Category = model('Category', category);
export const Material = model('Material', material);
export const Palette = model('Palette', palette);
export const Picture = model('Picture', picture);
export const Featured = model('Featured', featured);
export const Stock = model('Stock', stock);
export const Page = model('Page', pageSchema);
export const Setting = model('Setting', setting);
export const MessageTemplate = model('MessageTemplate', messageTemplate);
export const Coupon = model('Coupon', coupon);
export const Customer = model('Customer', customer);
export const Staff = model('Staff', staff);
export const Design = model('Design', design);
export const Review = model('Review', review);
export const Subscriber = model('Subscriber', subscriber);
export const Order = model('Order', order);
export const Counter = model('Counter', counter);
export const Outbox = model('Outbox', outbox);
export const Audit = model('Audit', audit);
export const Throttle = model('Throttle', throttle);
export const Revoked = model('Revoked', revoked);

/** Next number of a series, safe with many orders at once. */
export async function nextNumber(name, start = 1) {
  await Counter.updateOne({ _id: name }, { $setOnInsert: { seq: start - 1 } }, { upsert: true }).catch((e) => {
    if (e.code !== 11000) throw e;
  });
  const row = await Counter.findOneAndUpdate({ _id: name }, { $inc: { seq: 1 } }, { returnDocument: 'after' });
  return row.seq;
}
