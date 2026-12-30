export const money = (n) => '₹' + Math.round(n || 0).toLocaleString('en-IN');
/** Rupees and paise for an invoice. A rest too small to print is 0.00, never -0.00. */
export const amount = (n) => (Math.round((n || 0) * 100) / 100 || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const day = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
export const time = (d) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
/** Pair or belt, for counting */
export const unit = (type, n) => (type === 'belts' ? (n === 1 ? 'belt' : 'belts') : (n === 1 ? 'pair' : 'pairs'));
/** Tracking address after another courier is chosen: an address typed by hand stays, the usual one of another courier does not. */
export const courierUrl = (couriers, name, url) => (url && !couriers.some((c) => c.url === url) ? url : couriers.find((c) => c.name === name)?.url || '');
