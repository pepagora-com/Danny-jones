/**
 * The way from a Shopify shop into the designer and back.
 *
 * In:  /studio/<shoe>?shopify=1&variant=<id>&product=<id>&size=<size>&state=<random>&return=<address of the product page>
 * Out: <address of the product page>#dj-design=<base64url of { v: variant, s: state, p: lines of the cart }>
 *
 * The answer travels behind the #, so no server sees or logs it. The shop's page puts it in the cart
 * and accepts it only with the random state it gave out itself.
 */
const one = (v) => (typeof v === 'string' ? v : '');

/** The visit from Shopify, or null when somebody uses the designer on this website. Never trusts an address of another shop. */
export function shopifyVisit(query, store) {
  if (one(query.shopify) !== '1' || !store) return null;
  const variant = one(query.variant);
  const state = one(query.state);
  let back;
  try {
    back = new URL(one(query.return));
  } catch {
    return null;
  }
  if (back.protocol !== 'https:' || back.host !== store.trim().toLowerCase() || back.username || back.password) return null;
  if (!/^\d{1,20}$/.test(variant) || !/^[\w-]{16,64}$/.test(state)) return null;
  back.hash = '';
  const product = one(query.product);
  return { back: back.href, variant, state, product: /^\d{1,20}$/.test(product) ? product : '', size: one(query.size).slice(0, 10) };
}

export function backToShop(visit, lines) {
  const bytes = new TextEncoder().encode(JSON.stringify({ v: visit.variant, s: visit.state, p: lines }));
  let raw = '';
  for (const b of bytes) raw += String.fromCharCode(b);
  return `${visit.back}#dj-design=${btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}
