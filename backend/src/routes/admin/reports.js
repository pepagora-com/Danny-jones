import { Router } from 'express';
import { Order, Review, Stock } from '../../models/index.js';
import { need } from '../../middleware/auth.js';
import { shop } from '../../services/settings.js';
import { late, redact } from './orders.js';
import { text } from '../../lib/util.js';

const r = Router();
const PAID = { 'payment.status': { $in: ['paid', 'partly-refunded', 'refunded'] } };
const day = { $dateToString: { date: '$createdAt', format: '%Y-%m-%d', timezone: 'Asia/Kolkata' } };

/** What needs somebody today. Money only for those who may see it. */
r.get('/home', async (req, res) => {
  const { settings } = await shop();
  const from = new Date(Date.now() - 30 * 864e5);
  const see = req.can('orders');
  const [counts, open, money, days, waitingReviews, low, returns, refunds] = await Promise.all([
    Order.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    Order.find({ status: { $nin: ['delivered', 'cancelled', 'refunded'] } }).select('-items.design -items.breakdown').sort('eta.to').limit(1000).lean(),
    Order.aggregate([{ $match: { ...PAID, createdAt: { $gte: from } } }, { $group: { _id: null, total: { $sum: '$totals.total' }, refunded: { $sum: '$payment.refunded' }, orders: { $sum: 1 } } }]),
    Order.aggregate([{ $match: { ...PAID, createdAt: { $gte: from } } }, { $group: { _id: day, total: { $sum: '$totals.total' }, orders: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    Review.countDocuments({ status: 'waiting' }),
    Stock.countDocuments({ low: { $gt: 0 }, $expr: { $lte: ['$qty', '$low'] } }),
    Order.countDocuments({ returns: { $elemMatch: { status: { $nin: ['refunded', 'replaced', 'declined'] } } } }),
    Order.countDocuments({ refundRequests: { $elemMatch: { status: 'waiting' } } }),
  ]);
  const lateOnes = open.map((o) => ({ ...o, late: late(o, settings.stageDays) })).filter((o) => o.late && !(o.status === 'received' && o.payment.status === 'pending' && o.payment.method !== 'cod'));
  res.json({
    waitingReviews, low,
    ...(see ? {
    counts: Object.fromEntries(counts.map((c) => [c._id, c.n])),
    late: lateOnes.sort((a, b) => b.late - a.late).slice(0, 8).map((o) => ({ ...redact(o, req.can), late: o.late })),
    lateCount: lateOnes.length, returns,
    } : {}),
    ...(req.can('refund') ? { refunds } : {}),
    ...(req.can('money') ? { money: money[0] || { total: 0, refunded: 0, orders: 0 }, days: days.map((d) => ({ date: d._id, total: d.total, orders: d.orders })) } : {}),
  });
});

r.get('/sales', need('reports'), async (req, res) => {
  const from = new Date(text(req.query.from) || Date.now() - 30 * 864e5);
  const to = new Date(+new Date(text(req.query.to) || Date.now()) + 864e5);
  const match = { ...PAID, createdAt: { $gte: from, $lt: to } };
  const [sum, products, states, gst, sizes] = await Promise.all([
    Order.aggregate([{ $match: match }, { $group: { _id: null, orders: { $sum: 1 }, total: { $sum: '$totals.total' }, tax: { $sum: '$totals.tax' }, discount: { $sum: '$totals.discount' }, refunded: { $sum: '$payment.refunded' } } }]),
    Order.aggregate([{ $match: match }, { $unwind: '$items' }, { $group: { _id: '$items.name', qty: { $sum: '$items.qty' }, total: { $sum: '$items.lineTotal' }, custom: { $sum: { $cond: ['$items.customised', '$items.qty', 0] } } } }, { $sort: { total: -1 } }, { $limit: 50 }]),
    Order.aggregate([{ $match: match }, { $group: { _id: '$shipTo.state', orders: { $sum: 1 }, total: { $sum: '$totals.total' } } }, { $sort: { total: -1 } }]),
    Order.aggregate([{ $match: match }, { $unwind: '$items' }, { $group: { _id: { rate: '$items.taxRate', hsn: '$items.hsn' }, taxable: { $sum: '$items.taxable' }, tax: { $sum: '$items.tax' }, qty: { $sum: '$items.qty' } } }, { $sort: { '_id.rate': 1 } }]),
    Order.aggregate([{ $match: match }, { $unwind: '$items' }, { $match: { 'items.kind': 'custom', 'items.type': { $ne: 'belts' } } }, { $group: { _id: '$items.size', qty: { $sum: '$items.qty' } } }, { $sort: { qty: -1 } }]),
  ]);
  res.json({ sum: sum[0] || { orders: 0, total: 0, tax: 0, discount: 0, refunded: 0 }, products, states, gst: gst.map((g) => ({ ...g._id, taxable: g.taxable, tax: g.tax, qty: g.qty })), sizes });
});

export default r;
