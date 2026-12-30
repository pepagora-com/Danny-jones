/** What a person may ask for: a copy of their data, and to have it erased. */
import { Audit, Customer, Design, Order, Outbox, Review, Subscriber } from '../models/index.js';
import { missing } from '../lib/errors.js';

/** By account id for the customer, by email (guest orders too) for an administrator. */
export async function exportPerson({ id, email }) {
  const account = await Customer.findOne(id ? { _id: id } : { email }).select('-session -note').lean();
  const [orders, designs, reviews, newsletter] = await Promise.all([
    Order.find(id ? { customerId: id } : { 'customer.email': email }).select('number createdAt status customer shipTo billTo items.name items.option items.sizeText items.qty items.lineTotal items.note items.design totals payment.method payment.status payment.refunded returns invoice').sort('createdAt').lean(),
    account ? Design.find({ customer: account._id }).select('code name design image createdAt').lean() : [],
    account ? Review.find({ customer: account._id }).select('rating text status createdAt').lean() : [],
    Subscriber.findOne({ email: account?.email || email }).select('email createdAt').lean(),
  ]);
  if (!account && !orders.length && !newsletter) throw missing('This customer');
  return { made: new Date(), account, orders, designs, reviews, newsletter };
}

/** Remove an account. Orders stay without it, because invoices have to be kept for the tax office. */
export async function eraseAccount(c) {
  await Promise.all([
    Design.deleteMany({ customer: c._id }),
    Review.updateMany({ customer: c._id }, { $set: { name: 'Customer' }, $unset: { customer: 1 } }),
    Order.updateMany({ customerId: c._id }, { $unset: { customerId: 1 } }),
    Subscriber.deleteOne({ email: c.email }),
  ]);
  await Customer.deleteOne({ _id: c._id });
}
/** Also newsletter, sent emails, and the contact of orders that never led to a payment or invoice. */
export async function erasePerson(email) {
  const account = await Customer.findOne({ email });
  if (account) await eraseAccount(account);
  const mine = { 'customer.email': email };
  const [news, mails, , orders] = await Promise.all([
    Subscriber.deleteOne({ email }),
    Outbox.deleteMany({ to: email }),
    Audit.updateMany({ target: email }, { $set: { target: 'Erased customer' } }),
    Order.updateMany(
      { ...mine, status: 'cancelled', 'payment.status': { $in: ['pending', 'failed'] }, 'invoice.number': null },
      { $set: { 'customer.name': 'Erased', 'customer.email': 'erased@example.invalid', 'customer.phone': '' }, $unset: { shipTo: 1, billTo: 1, visitor: 1 } },
    ),
  ]);
  const kept = await Order.countDocuments(mine);
  if (!account && !news.deletedCount && !mails.deletedCount && !orders.modifiedCount && !kept) throw missing('This customer');
  return { account: !!account, ordersErased: orders.modifiedCount, ordersKept: kept };
}
