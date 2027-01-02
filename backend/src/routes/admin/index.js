import { Router } from 'express';
import bcrypt from 'bcryptjs';
import QRCode from 'qrcode';
import { z } from 'zod';
import { Audit, Outbox, Order, Staff } from '../../models/index.js';
import { deviceOf, need, signInStaff, signOutStaff, staff } from '../../middleware/auth.js';
import { bad, HttpError, missing, parse } from '../../lib/errors.js';
import { FLOW, CLOSED, RETURN, RIGHTS, ROLES, SHIPMENT, STATES } from '../../lib/constants.js';
import { keyed, page, text, token } from '../../lib/util.js';
import { clear, hit, signInGuard } from '../../lib/guard.js';
import { checkPassword } from '../../lib/passwords.js';
import { addressFor, newSecret, seal, stepOf, unseal } from '../../lib/totp.js';
import { record, warnOwners } from '../../services/site.js';
import { shop } from '../../services/settings.js';
import { razorpayReady } from '../../services/razorpay.js';
import { config } from '../../config.js';
import orders, { messageFor } from './orders.js';
import catalogue from './catalogue.js';
import media from './media.js';
import reports from './reports.js';

const r = Router();
const password = z.string().min(10, 'Use 10 characters or more').max(72, 'Use at most 72 characters');
const profile = (s) => ({ id: s.id, name: s.name, email: s.email, role: s.role, roleName: ROLES[s.role]?.name, can: ROLES[s.role]?.can || [], mustChange: s.mustChange, needTwoStep: config.twoStep && !s.twoStep });
const decoy = bcrypt.hashSync(token(), 12);

const WRONG = 'The email or the password is not right. After several wrong tries sign-in stops for 15 minutes.';
r.post('/login', async (req, res) => {
  const d = parse(z.object({ email: z.string().max(200), password: z.string().max(200), code: z.string().trim().max(40).default('') }), req.body);
  const email = d.email.trim().toLowerCase();
  const s = await Staff.findOne({ email }).select('+password +two');
  const guard = await signInGuard(req, 'staff', email, deviceOf(req, 'staff', s));
  const ok = await bcrypt.compare(d.password, s?.password || decoy);
  if (!s || !ok || !s.active || !guard.ok) {
    if (s) record(req, 'Sign-in failed', s.email);
    if (s && !guard.ok) warnOwners(`signin:${s.id}`, 'Many wrong passwords in the shop admin', `Somebody has tried to sign in as ${s.email} many times with a wrong password. If this was not a colleague, choose a new password for this account.`);
    throw new HttpError(401, WRONG);
  }
  await guard.passed();
  if (config.twoStep && s.twoStep) {
    if (!d.code) return res.json({ need: 'code' });
    await checkCode(req, s, d.code);
  }
  await Staff.updateOne({ _id: s._id }, { lastSeen: new Date() });
  signInStaff(res, s);
  req.staff = s;
  record(req, 'Signed in', s.email);
  res.json({ me: profile(s) });
});
/** A code of the authenticator app, or one of the recovery codes. Each works once. */
async function checkCode(req, s, given) {
  const code = given.replace(/[\s-]/g, '').toLowerCase();
  const key = `code:${s.id}`;
  const free = await hit(key, 10, 60);
  let ok = false;
  if (free && /^\d{6}$/.test(code)) {
    const step = stepOf(unseal(s.two.secret), code);
    ok = step != null && !!(await Staff.updateOne({ _id: s._id, $or: [{ 'two.last': null }, { 'two.last': { $lt: step } }] }, { $set: { 'two.last': step } })).modifiedCount;
  } else if (free && code.length >= 10) {
    const hash = keyed(`recovery:${code}`);
    ok = !!(await Staff.updateOne({ _id: s._id, 'two.recovery': hash }, { $pull: { 'two.recovery': hash } })).modifiedCount;
    if (ok) record(req, 'Used a recovery code', s.email);
  }
  if (ok) return clear(key);
  record(req, 'Wrong sign-in code', s.email);
  if (!free) warnOwners(`code:${s.id}`, 'Many wrong codes in the shop admin', `Somebody knows the password of ${s.email} and has entered many wrong codes. Choose a new password for this account now.`);
  throw new HttpError(401, free ? 'This code is not right. Wait for the next one in your app.' : 'Too many wrong codes. Try again in an hour.', { code: 'Not right' });
}
r.post('/logout', async (req, res) => {
  await signOutStaff(req, res);
  res.json({ ok: true });
});

r.use(staff);

r.get('/me', async (req, res) => {
  const { settings } = await shop();
  res.json({
    me: profile(req.staff),
    lists: {
      flow: FLOW, closed: CLOSED, shipment: SHIPMENT, returns: RETURN, states: STATES,
      teams: settings.teams || [], couriers: (settings.couriers || []).filter((c) => c.on), stageDays: settings.stageDays,
      ...(req.can('admin') ? { roles: ROLES, rights: RIGHTS } : {}),
    },
  });
});
r.post('/password', async (req, res) => {
  const d = parse(z.object({ current: z.string().max(200), password }), req.body);
  const s = await Staff.findById(req.staff._id).select('+password');
  if (!(await bcrypt.compare(d.current, s.password))) throw bad('The current password is not right.', { current: 'Not right' });
  if (d.current === d.password) throw bad('Choose a new password.', { password: 'This is the old one' });
  await checkPassword(d.password, s.email);
  s.password = await bcrypt.hash(d.password, 12);
  s.mustChange = false;
  s.session += 1;
  await s.save();
  signInStaff(res, s);
  res.json({ me: profile(s) });
});

/* ---------------- Authenticator app ---------------- */
r.post('/two-step/start', async (req, res) => {
  const d = parse(z.object({ password: z.string().max(200), code: z.string().trim().max(40).default('') }), req.body);
  const s = await Staff.findById(req.staff._id).select('+password +two');
  if (!(await hit(`start:${s.id}`, 10, 60))) throw new HttpError(429, 'Too many tries. Try again in an hour.');
  if (!(await bcrypt.compare(d.password, s.password))) throw bad('The password is not right.', { password: 'Not right' });
  // A new phone needs a code of the old one; without it an administrator sets it back
  if (s.twoStep) await checkCode(req, s, d.code).catch((e) => { throw bad(e.message, { code: 'Not right' }); });
  const secret = newSecret();
  await Staff.updateOne({ _id: s._id }, { $set: { 'two.next': seal(secret) } });
  const address = addressFor(secret, s.email);
  res.json({ secret: secret.match(/.{4}/g).join(' '), address, qr: await QRCode.toDataURL(address, { margin: 1, width: 240 }) });
});
r.post('/two-step/confirm', async (req, res) => {
  const d = parse(z.object({ code: z.string().trim().max(10) }), req.body);
  const s = await Staff.findById(req.staff._id).select('+two');
  if (!s.two?.next) throw bad('Start again.');
  if (!(await hit(`confirm:${s.id}`, 20, 60))) throw new HttpError(429, 'Too many tries. Try again in an hour.');
  const step = stepOf(unseal(s.two.next), d.code.replace(/\s/g, ''));
  if (step == null) throw bad('This code is not right. Check that the time of your phone is set automatically.', { code: 'Not right' });
  const recovery = Array.from({ length: 8 }, () => token(6));
  s.two = { secret: s.two.next, last: step, recovery: recovery.map((c) => keyed(`recovery:${c}`)) };
  s.twoStep = true;
  s.session += 1; // signs out other devices
  await s.save();
  signInStaff(res, s);
  record(req, 'Set up the authenticator app', s.email);
  res.json({ me: profile(s), recovery: recovery.map((c) => c.match(/.{4}/g).join('-')) });
});

r.use('/orders', orders);
r.use('/reports', reports);

/* ---------------- Staff and history ---------------- */
const staffSchema = z.object({
  name: z.string().trim().min(2, 'Enter a name').max(100),
  email: z.email('Enter a valid email address').transform((v) => v.toLowerCase()),
  role: z.enum(Object.keys(ROLES), 'Choose a role'),
  active: z.boolean().default(true),
  password: password.optional().or(z.literal('')),
});
const lastSuper = async (id) => !(await Staff.exists({ role: 'super', active: true, _id: { $ne: id } }));

r.get('/staff', need('admin'), async (req, res) => res.json({ rows: await Staff.find().sort('name').lean() }));
r.post('/staff', need('admin'), async (req, res) => {
  const d = parse(staffSchema, req.body);
  if (!d.password) throw bad('Give a first password.', { password: 'Needed for a new person' });
  await checkPassword(d.password, d.email);
  const s = await Staff.create({ ...d, password: await bcrypt.hash(d.password, 12), mustChange: true });
  record(req, 'Added staff', s.email, { role: s.role });
  if (s.role === 'super') tellSuper(req, s);
  res.status(201).json({ id: s.id });
});
r.put('/staff/:id', need('admin'), async (req, res) => {
  const d = parse(staffSchema, req.body);
  const s = await Staff.findById(text(req.params.id));
  if (!s) throw missing('This person');
  if (s.role === 'super' && (d.role !== 'super' || !d.active) && (await lastSuper(s._id))) throw bad('Keep at least one active Super admin.');
  if (d.password) await checkPassword(d.password, d.email);
  const raised = d.role === 'super' && d.active && (s.role !== 'super' || !s.active);
  if (s.role !== d.role || s.active !== d.active || d.password) s.session += 1;
  Object.assign(s, { name: d.name, email: d.email, role: d.role, active: d.active });
  if (d.password) Object.assign(s, { password: await bcrypt.hash(d.password, 12), mustChange: !s._id.equals(req.staff._id) });
  await s.save();
  if (s._id.equals(req.staff._id)) signInStaff(res, s);
  record(req, 'Changed staff', s.email, { role: s.role, active: s.active, ...(d.password ? { password: 'new' } : {}) });
  if (raised) tellSuper(req, s);
  res.json({ ok: true });
});
const tellSuper = (req, s) => warnOwners(`super:${s.id}`, 'New Super admin in the shop', `${req.staff.name} has made ${s.name} (${s.email}) a Super admin. If this is not right, change it in the admin under Staff.`);
/** For somebody who has lost the phone. The next sign-in sets up a new one. */
r.post('/staff/:id/two-step/reset', need('admin'), async (req, res) => {
  const s = await Staff.findById(text(req.params.id));
  if (!s) throw missing('This person');
  if (s._id.equals(req.staff._id)) throw bad('Another administrator has to do this for you.');
  await Staff.updateOne({ _id: s._id }, { $set: { twoStep: false }, $unset: { two: 1 }, $inc: { session: 1 } });
  record(req, 'Set back the authenticator app', s.email);
  warnOwners(`reset:${s.id}`, 'Authenticator app set back in the shop admin', `${req.staff.name} has set back the authenticator app of ${s.name} (${s.email}).`);
  res.json({ ok: true });
});
r.get('/history', need('admin'), async (req, res) => {
  const { limit, skip, number } = page(req.query, 50);
  const [rows, total] = await Promise.all([Audit.find().sort('-createdAt').skip(skip).limit(limit).lean(), Audit.countDocuments()]);
  res.json({ rows, page: number, pages: Math.ceil(total / limit), total });
});
r.get('/messages', need('msg'), async (req, res) => {
  const { limit, skip, number } = page(req.query, 50);
  const hide = req.can('contact') ? '' : '-to';
  const [rows, total] = await Promise.all([Outbox.find().select(hide).sort('-createdAt').skip(skip).limit(limit).lean(), Outbox.countDocuments()]);
  res.json({ rows: rows.map((m) => messageFor(m, req.can)), page: number, pages: Math.ceil(total / limit), total });
});
r.get('/health', need('admin'), async (req, res) => {
  const { settings } = await shop();
  const s = settings.seller || {};
  res.json({
    checks: [
      ['Razorpay keys', razorpayReady(), 'Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in the backend .env file'],
      ['Razorpay webhook', !!config.razorpay.webhookSecret, 'Set RAZORPAY_WEBHOOK_SECRET and add the webhook in the Razorpay dashboard'],
      ['Email sending', !!config.mail.host, 'Set the SMTP values in the backend .env file'],
      ['Test payments off', !config.allowTestPayments, 'Set ALLOW_TEST_PAYMENTS=false before the shop opens'],
      ['GSTIN', !!s.gstin, 'Add it under Settings, Shop'],
      ['Shop email', !!s.email, 'Add it under Settings, Shop'],
      ['Site address uses https', config.siteUrl.startsWith('https://'), 'Set SITE_URL in the backend .env file'],
    ].map(([name, ok, help]) => ({ name, ok, help })),
    paidButWaiting: await Order.countDocuments({ status: 'cancelled', 'payment.status': 'paid' }),
  });
});

r.use('/', media);
r.use('/', catalogue);
export default r;
