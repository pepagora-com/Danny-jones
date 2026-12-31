import { Setting, Material, Palette, Picture } from '../models/index.js';
import { configure } from '../engine/design-engine.js';

/**
 * Settings and materials are read on almost every request, so they are kept in
 * memory for a few seconds. A change in the admin clears the copy at once.
 */
let cache = null;
let until = 0;

export async function shop() {
  if (cache && Date.now() < until) return cache;
  const [rows, materials, palettes, pictures] = await Promise.all([
    Setting.find().lean(),
    Material.find().sort('order').lean(),
    Palette.find().sort('order').lean(),
    Picture.find({ kind: 'texture' }).sort('createdAt').lean(),
  ]);
  const settings = Object.fromEntries(rows.map((r) => [r._id, r.value]));
  cache = { settings, materials: engineMaterials(materials), materialRows: materials, palettes, textures: engineTextures(pictures) };
  configure({ materials: cache.materials, charges: settings.charges, textures: cache.textures });
  until = Date.now() + 10_000;
  return cache;
}
export function forgetShop() {
  cache = null;
}

/** The compact form the design engine works with. */
export const engineMaterials = (rows) =>
  Object.fromEntries(
    rows.map((m) => [
      m.key,
      {
        n: m.name,
        s: m.note,
        up: m.charge,
        ...(m.grains?.length ? { g: m.grains.map((g) => [g.key, g.name, g.charge]) } : {}),
        ...(m.own ? { own: true, base: m.base, tex: m.texture, sc: m.scale } : {}),
        ...(m.active && !m.removed ? {} : { off: true }),
      },
    ]),
  );
/** Removed ones stay known, so orders that use them can still be read. */
export const engineTextures = (rows) => rows.map((p) => ({ name: p.name, src: p.url, ...(p.removed ? { off: true } : {}) }));

/** What the website may know. Never add keys or secrets here. */
export function publicSettings(s) {
  const { gstin, ...seller } = s.seller || {};
  return {
    seller: { ...seller, gstin: gstin || undefined },
    lead: s.lead,
    shipping: (s.shipping || []).filter((x) => x.on),
    returns: s.returns,
    promo: s.promo,
    payments: s.payments,
    seo: s.seo,
    taxInclusive: s.tax?.mode !== 'exclusive',
  };
}
