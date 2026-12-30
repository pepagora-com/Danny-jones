import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { Customer, Design, Order, Product, Review } from '../models/index.js';
import { deviceOf, needCustomer, signInCustomer, signOutCustomer } from '../middleware/auth.js';
import { bad, conflict, HttpError, missing, parse } from '../lib/errors.js';
import { addDays, greeting, sha256, text, token } from '../lib/util.js';
import { config } from '../config.js';
import { hit, signInGuard } from '../lib/guard.js';
import { checkPassword } from '../lib/passwords.js';
import { mailReady, sendMail } from '../services/mail.js';
import { eraseAccount, exportPerson } from '../services/privacy.js';
import { cleanDesign, priceDesign } from '../services/designs.js';
import { shop } from '../services/settings.js';
import { card } from './catalog.js';
import { publicOrder } from './orders.js';
import { addressSchema, personName, phone } from './schemas.js';

const r = Router();
const password = z.string().min(8, 'Use 8 characters or more').max(72, 'Use at most 72 characters');
const me = (c) => c && { name: c.name, email: c.email, phone: c.phone, addresses: c.addresses, wishlist: c.wishlist, news: c.news };
const decoy = bcrypt.hashSync(token(), 11);

r.get('/me', (req, res) => res.json({ me: me(req.customer) || null }));

const sendLink = (to, name, subject, text, path) => sendMail({ to, subject, body: `Hello ${greeting(name)}, ${text}\n\n${config.siteUrl}${path}\n\nIf you did not ask for this, you can ignore this message.` });

r.post('/register', async (req, res) => {
  const d = parse(z.object({ name: personName(), email: z.email('Enter a valid email address'), password, phone: phone.optional().or(z.literal('')), news: z.boolean().optional() }), req.body);
  const email = d.email.toLowerCase();
  await checkPassword(d.password, email);
  const hash = await bcrypt.hash(d.password, 11);
  const old = await Customer.findOne({ email });
  if (!mailReady()) {
    if (old) throw new HttpError(409, 'There is already an account with this email. Sign in instead.', { email: 'Already in use' });
    const c = await Customer.create({ ...d, email, password: hash, verified: true });
    signInCustomer(res, c);
    return res.status(201).json({ me: me(c) });
  }
  // The answer is the same whether the account exists or not; the email tells its owner
  res.status(202).json({ sent: true });
  if (!(await hit(`mail:${email}`, 6, 60))) return;
  if (old && old.verified !== false) {
    await sendLink(email, old.name, 'You already have an account', 'somebody wanted to open an account at Danny & Jones with this email address, but you already have one. Sign in or choose a new password here:', '/account');
    return;
  }
  const key = token(24);
  const values = { name: d.name, phone: d.phone, news: !!d.news, password: hash, verified: false, confirm: { hash: sha256(key), until: addDays(new Date(), 1) } };
  const saved = await Customer.updateOne({ email, verified: old ? false : { $exists: false } }, { $set: values }, { upsert: !old }).catch(() => null);
  if (saved) await sendLink(email, d.name, 'Confirm your email address', 'open this link within one day to finish your account at Danny & Jones:', `/account/confirm#key=${key}`);
});
/** Needs the password too, so nobody can prepare an account for somebody else's address. */
r.post('/confirm', async (req, res) => {
  const d = parse(z.object({ key: z.string().min(10).max(100), password: z.string().max(200) }), req.body);
  const c = await Customer.findOne({ 'confirm.hash': sha256(d.key), 'confirm.until': { $gt: new Date() } }).select('+password');
  if (!c) throw bad('This link has been used or is too old. Create the account again to get a new one.');
  if (!(await hit(`confirm:${c.id}`, 10, 60)) || !(await bcrypt.compare(d.password, c.password))) throw bad('The password is not right.', { password: 'Not right' });
  await Customer.updateOne({ _id: c._id }, { $set: { verified: true }, $unset: { confirm: 1 } });
  signInCustomer(res, c);
  res.json({ me: me(c) });
});

r.post('/login', async (req, res) => {
  const d = parse(z.object({ email: z.string().max(200), password: z.string().max(200) }), req.body);
  const email = d.email.trim().toLowerCase();
  const c = await Customer.findOne({ email }).select('+password');
  const guard = await signInGuard(req, 'customer', email, deviceOf(req, 'customer', c));
  const ok = await bcrypt.compare(d.password, c?.password || decoy); // same time with or without an account
  if (!guard.ok) throw new HttpError(429, 'Too many wrong passwords. Wait 15 minutes, or choose a new password.');
  if (!c || !ok || c.blocked) throw new HttpError(401, 'The email or the password is not right.');
  await guard.passed();
  if (c.verified === false) throw new HttpError(403, 'Please open the link in our email first. To get a new one, create the account again.');
  signInCustomer(res, c);
  res.json({ me: me(c) });
});

r.post('/logout', async (req, res) => {
  await signOutCustomer(req, res);
  res.json({ ok: true });
});

r.post('/forgot', async (req, res) => {
  const { email } = parse(z.object({ email: z.email('Enter a valid email address') }), req.body);
  const c = await Customer.findOne({ email: email.toLowerCase() });
  res.json({ ok: true }); // never says whether the account exists
  if (c && (await hit(`forgot:${c.id}`, 3, 60))) {
    const key = token(24);
    await Customer.updateOne({ _id: c._id }, { reset: { hash: sha256(key), until: addDays(new Date(), 1 / 24) } });
    await sendLink(c.email, c.name, 'Choose a new password', 'open this link within one hour to choose a new password for Danny & Jones:', `/account/reset#key=${key}`);
  }
});

r.post('/reset', async (req, res) => {
  const d = parse(z.object({ key: z.string().min(10).max(100), password }), req.body);
  const link = { 'reset.hash': sha256(d.key), 'reset.until': { $gt: new Date() } };
  const who = await Customer.findOne(link).select('email');
  if (who) await checkPassword(d.password, who.email);
  const c = who && !who.blocked && await Customer.findOneAndUpdate(
    { _id: who._id, ...link },
    { $set: { password: await bcrypt.hash(d.password, 11), verified: true }, $unset: { reset: 1, confirm: 1 }, $inc: { session: 1 } },
    { returnDocument: 'after' },
  );
  if (!c) throw bad('This link has been used or is too old. Ask for a new one.');
  signInCustomer(res, c);
  res.json({ me: me(c) });
});

/* Saved designs can be shared by code, so reading one needs no account */
r.get('/designs/:code', async (req, res) => {
  const d = await Design.findOne({ code: text(req.params.code) }).populate('product', 'slug name active').lean();
  if (!d || !d.product?.active) throw missing('This design');
  res.json({ code: d.code, name: d.name, design: d.design, product: d.product.slug });
});
r.post('/designs', async (req, res) => {
  const d = parse(z.object({ product: z.string().max(80), name: z.string().trim().max(60).default(''), design: z.record(z.string(), z.any()) }), req.body);
  await shop();
  const p = await Product.findOne({ slug: d.product, active: true, kind: 'custom' }).lean();
  if (!p) throw missing('This shoe');
  const design = cleanDesign(p, d.design);
  const row = await Design.create({ code: token(6), customer: req.customer?._id, product: p._id, name: d.name || p.name, design, image: p.looks[design.look]?.image });
  res.status(201).json({ code: row.code });
});

r.use(needCustomer);

r.patch('/me', async (req, res) => {
  const d = parse(z.object({ name: personName().optional(), phone: phone.optional().or(z.literal('')), news: z.boolean().optional() }), req.body);
  Object.assign(req.customer, d);
  await req.customer.save();
  res.json({ me: me(req.customer) });
});
r.post('/password', async (req, res) => {
  const d = parse(z.object({ current: z.string().max(200), password }), req.body);
  const c = await Customer.findById(req.customer._id).select('+password +reset');
  if (!(await hit(`own:${c.id}`, 10, 15))) throw new HttpError(429, 'Too many tries. Wait 15 minutes.');
  if (!(await bcrypt.compare(d.current, c.password))) throw bad('The current password is not right.', { current: 'Not right' });
  await checkPassword(d.password, c.email);
  c.password = await bcrypt.hash(d.password, 11);
  c.set('reset', undefined); // a link that is still under way stops working
  c.session += 1; // signs out other devices
  await c.save();
  signInCustomer(res, c);
  res.json({ ok: true });
});
/** Everything the shop keeps about this account. */
r.get('/export', async (req, res) => res.attachment('my-danny-and-jones-data.json').json(await exportPerson({ id: req.customer._id })));
r.post('/delete', async (req, res) => {
  const d = parse(z.object({ password: z.string().max(200) }), req.body);
  const c = await Customer.findById(req.customer._id).select('+password');
  if (!(await hit(`own:${c.id}`, 10, 15))) throw new HttpError(429, 'Too many tries. Wait 15 minutes.');
  if (!(await bcrypt.compare(d.password, c.password))) throw bad('The password is not right.', { password: 'Not right' });
  await eraseAccount(c);
  await signOutCustomer(req, res);
  res.json({ ok: true });
});
r.post('/addresses', async (req, res) => {
  const a = parse(addressSchema, req.body);
  if (req.customer.addresses.length >= 10) throw bad('You can keep up to 10 addresses.');
  req.customer.addresses.push({ ...a, main: !req.customer.addresses.length });
  await req.customer.save();
  res.status(201).json({ me: me(req.customer) });
});
r.delete('/addresses/:id', async (req, res) => {
  req.customer.addresses.pull({ _id: text(req.params.id) });
  if (req.customer.addresses.length && !req.customer.addresses.some((a) => a.main)) req.customer.addresses[0].main = true;
  await req.customer.save();
  res.json({ me: me(req.customer) });
});
r.get('/wishlist', async (req, res) => {
  const rows = await Product.find({ _id: { $in: req.customer.wishlist.map((w) => w.product) }, active: true }).lean();
  res.json({ products: rows.map(card) });
});
r.put('/wishlist/:slug', async (req, res) => {
  const p = await Product.findOne({ slug: text(req.params.slug) });
  if (!p) throw missing('This product');
  const has = req.customer.wishlist.some((w) => w.product.equals(p._id));
  await Customer.updateOne({ _id: req.customer._id }, has ? { $pull: { wishlist: { product: p._id } } } : { $push: { wishlist: { $each: [{ product: p._id, look: 0 }], $slice: -100 } } });
  res.json({ on: !has });
});
r.get('/designs', async (req, res) => {
  await shop();
  const rows = await Design.find({ customer: req.customer._id }).sort('-createdAt').limit(100).populate('product').lean();
  res.json({ designs: rows.filter((d) => d.product).map((d) => ({ code: d.code, name: d.name, image: d.image, at: d.createdAt, product: { slug: d.product.slug, name: d.product.name }, price: priceDesign(d.product, d.design).total })) });
});
r.delete('/designs/:code', async (req, res) => {
  await Design.deleteOne({ code: text(req.params.code), customer: req.customer._id });
  res.json({ ok: true });
});
r.get('/orders', async (req, res) => {
  const rows = await Order.find({ customerId: req.customer._id }).sort('-createdAt').limit(100).lean();
  res.json({ orders: rows.map((o) => publicOrder(o)) });
});
r.post('/reviews', async (req, res) => {
  const d = parse(z.object({ order: z.string().max(40), product: z.string().max(80), rating: z.number().int().min(1).max(5), text: z.string().trim().min(5, 'Write a few words').max(2000) }), req.body);
  const o = await Order.findOne({ number: d.order, customerId: req.customer._id, status: 'delivered' });
  const line = o?.items.find((i) => i.slug === d.product);
  if (!line) throw bad('You can review a product after it has been delivered.');
  await Review.create({ order: o._id, product: line.product, customer: req.customer._id, name: greeting(req.customer.name), rating: d.rating, text: d.text }).catch((e) => {
    if (e.code === 11000) throw conflict('You have already reviewed this pair.');
    throw e;
  });
  res.status(201).json({ ok: true });
});

export default r;
