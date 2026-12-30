/** Stages of an order, in order. */
export const FLOW = [
  ['received', 'Order received'],
  ['paid', 'Payment verified'],
  ['approved', 'Design approved'],
  ['queued', 'Production queued'],
  ['making', 'Production started'],
  ['quality', 'Quality check'],
  ['packing', 'Packaging'],
  ['ready', 'Ready for dispatch'],
  ['shipped', 'Shipped'],
  ['delivered', 'Delivered'],
];
export const CLOSED = [
  ['cancelled', 'Cancelled'],
  ['refunded', 'Refunded'],
];
export const STATUSES = [...FLOW, ...CLOSED].map((s) => s[0]);
export const STATUS_NAME = Object.fromEntries([...FLOW, ...CLOSED]);

export const SHIPMENT = [
  ['label', 'Label made'],
  ['pickup', 'Pickup booked'],
  ['picked', 'Picked up'],
  ['transit', 'In transit'],
  ['out', 'Out for delivery'],
  ['delivered', 'Delivered'],
  ['failed', 'Delivery failed'],
  ['rto', 'Coming back to the shop'],
  ['rtoin', 'Back at the shop'],
];
export const RETURN = [
  ['asked', 'Asked for'],
  ['approved', 'Approved'],
  ['pickup', 'Pickup booked'],
  ['received', 'Back at the shop'],
  ['checked', 'Checked'],
  ['refunded', 'Money paid back'],
  ['replaced', 'New pair in production'],
  ['declined', 'Declined'],
];
export const RETURN_REASONS = [
  'Too small',
  'Too large',
  'Fault in the leather or the making',
  'Not as designed',
  'Arrived damaged',
  'Something else',
];

/** What a member of staff may do. */
export const RIGHTS = [
  ['orders', 'See orders'],
  ['stage', 'Move an order to any stage'],
  ['make', 'Move an order through production'],
  ['send', 'Mark parcels as sent and delivered'],
  ['money', 'See prices and payments'],
  ['refund', 'Record payments and refunds'],
  ['cancel', 'Cancel an order'],
  ['invoice', 'Make GST invoices'],
  ['contact', 'See phone, email and address'],
  ['team', 'Give an order to a team'],
  ['notes', 'Write internal notes'],
  ['ship', 'Make parcels and labels'],
  ['return', 'Handle returns'],
  ['msg', 'Send messages'],
  ['stock', 'Change stock'],
  ['shoes', 'Change products, prices and coupons'],
  ['content', 'Change pages, texts and pictures'],
  ['people', 'See customers and reviews'],
  ['reports', 'See reports'],
  ['admin', 'Manage staff, settings and the history'],
];
const all = RIGHTS.map((r) => r[0]);
export const ROLES = {
  super: { name: 'Super admin', note: 'Everything, with staff, settings and the history.', can: all },
  ops: {
    name: 'Operations manager',
    note: 'Orders, production, parcels, returns, stock and all figures.',
    can: 'orders stage make send cancel notes team money refund contact ship return invoice msg stock people reports'.split(' '),
  },
  order: {
    name: 'Order manager',
    note: 'Orders, payments, invoices, returns and customers.',
    can: 'orders stage make cancel notes team money refund contact return invoice msg people'.split(' '),
  },
  prod: {
    name: 'Production manager',
    note: 'The production board and design sheets. No prices and no customer contacts.',
    can: 'orders make notes team stock'.split(' '),
  },
  stock: { name: 'Catalogue manager', note: 'Products, materials, prices, stock and pages.', can: 'stock shoes content'.split(' ') },
  ship: {
    name: 'Shipping manager',
    note: 'Parcels, labels, tracking and returns.',
    can: 'orders send notes contact ship return'.split(' '),
  },
  help: {
    name: 'Customer support',
    note: 'Customers, their orders and requests for help. No figures.',
    can: 'orders notes contact return msg people'.split(' '),
  },
};

export const STATES = [
  'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh',
  'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra',
  'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu',
  'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
];

/** UK, EU, US, foot length in cm */
export const SHOE_SIZES = [
  [6, 40, 7, 24.6], [6.5, 40.5, 7.5, 25], [7, 41, 8, 25.4], [7.5, 41.5, 8.5, 25.9], [8, 42, 9, 26.3],
  [8.5, 42.5, 9.5, 26.7], [9, 43, 10, 27.1], [9.5, 43.5, 10.5, 27.6], [10, 44, 11, 28], [10.5, 44.5, 11.5, 28.4],
  [11, 45, 12, 28.8], [11.5, 45.5, 12.5, 29.3], [12, 46, 13, 29.7],
];
export const WIDTHS = { D: 'Regular', E: 'Wide', EE: 'Extra wide', 35: '35 mm', 40: '40 mm' };
