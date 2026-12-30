import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { Audit, Outbox, Order, Staff } from '../../models/index.js';
import { need, signInStaff, signOutStaff, staff } from '../../middleware/auth.js';
import { bad, HttpError, missing, parse } from '../../lib/errors.js';
import { FLOW, CLOSED, RETURN, RIGHTS, ROLES, SHIPMENT, STATES } from '../../lib/constants.js';
import { page, text, token } from '../../lib/util.js';
import { record } from '../../services/site.js';
import { shop } from '../../services/settings.js';
import { razorpayReady } from '../../services/razorpay.js';
import { config } from '../../config.js';
import orders from './orders.js';
import catalogue from './catalogue.js';
import reports from './reports.js';

const r = Router();
const password = z.string().min(10, 'Use 10 characters or more').max(72, 'Use at most 72 characters');
const profile = (s) => ({ id: s.id, name: s.name, email: s.email, role: s.role, roleName: ROLES[s.role]?.name, can: ROLES[s.role]?.can || [], mustChange: s.mustChange });
const decoy = bcrypt.hashSync(token(), 12);

r.post('/login', async (req, res) => {
  const d = parse(z.object({ email: z.string().max(200), password: z.string().max(200) }), req.body);
  const s = await Staff.findOne({ email: d.email.trim().toLowerCase() }).select('+password');
  const locked = s?.lockedUntil && s.lockedUntil > new Date();
  const ok = await bcrypt.compare(d.password, s?.password || decoy);
  if (!s || !ok || locked || !s.active) {
    if (s && !ok && !locked) {
      const fails = s.fails + 1;
      await Staff.updateOne({ _id: s._id }, fails >= 8 ? { fails: 0, lockedUntil: new Date(Date.now() + 15 * 6e4) } : { fails });
    }
    throw new HttpError(401, 'The email or the password is not right. After 8 wrong tries an account is locked for 15 minutes.');
  }
  await Staff.updateOne({ _id: s._id }, { fails: 0, lockedUntil: null, lastSeen: new Date() });
  signInStaff(res, s);
  req.staff = s;
  record(req, 'Signed in', s.email);
  res.json({ me: profile(s) });
});
r.post('/logout', (req, res) => {
  signOutStaff(res);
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
  s.password = await bcrypt.hash(d.password, 12);
  s.mustChange = false;
  s.session += 1;
  await s.save();
  signInStaff(res, s);
  res.json({ me: profile(s) });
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
  const s = await Staff.create({ ...d, password: await bcrypt.hash(d.password, 12), mustChange: true });
  record(req, 'Added staff', s.email, { role: s.role });
  res.status(201).json({ id: s.id });
});
r.put('/staff/:id', need('admin'), async (req, res) => {
  const d = parse(staffSchema, req.body);
  const s = await Staff.findById(text(req.params.id));
  if (!s) throw missing('This person');
  if (s.role === 'super' && (d.role !== 'super' || !d.active) && (await lastSuper(s._id))) throw bad('Keep at least one active Super admin.');
  if (s.role !== d.role || s.active !== d.active || d.password) s.session += 1;
  Object.assign(s, { name: d.name, email: d.email, role: d.role, active: d.active });
  if (d.password) Object.assign(s, { password: await bcrypt.hash(d.password, 12), mustChange: !s._id.equals(req.staff._id) });
  await s.save();
  if (s._id.equals(req.staff._id)) signInStaff(res, s);
  record(req, 'Changed staff', s.email, { role: s.role, active: s.active });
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
  res.json({ rows, page: number, pages: Math.ceil(total / limit), total });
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

r.use('/', catalogue);
export default r;
