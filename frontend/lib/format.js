export const money = (n) => '₹' + Math.round(n || 0).toLocaleString('en-IN');
export const day = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
export const time = (d) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
/** Pair or belt, for counting */
export const unit = (type, n) => (type === 'belts' ? (n === 1 ? 'belt' : 'belts') : (n === 1 ? 'pair' : 'pairs'));
