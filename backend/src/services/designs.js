import {
  useProduct, newDesign, partsOf, colourable, fits, buildOpts, PATTERNS, FONTS, PLACES, tidy, price, isStandard,
  placeText, toneOf, buildName, spec, slotsOf, MATERIALS, textureOf,
} from '../engine/design-engine.js';
import { bad } from '../lib/errors.js';

const HEX = /^#[0-9a-f]{6}$/i;
const ART = /^\/uploads\/artwork\/[a-f0-9]{24}\.webp$/;
const patterns = new Set(PATTERNS.map((p) => p[0]));
const fonts = new Set(FONTS.map((f) => f[0]));
const num = (v, min, max, fallback) => (Number.isFinite(+v) && v !== null && v !== '' ? Math.min(max, Math.max(min, +v)) : fallback);
const only = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
const isObject = (v) => v && typeof v === 'object' && !Array.isArray(v);

function cleanPattern(pt) {
  if (!isObject(pt) || pt.id === 'none') return undefined;
  if (pt.id !== 'art' && !patterns.has(pt.id)) return undefined;
  const texture = textureOf(pt);
  if (pt.id === 'art' && !(texture ? !texture.off : ART.test(pt.src))) return undefined;
  return only({
    id: pt.id,
    src: pt.id === 'art' ? pt.src : undefined,
    s: num(pt.s, 0.1, 4, 1),
    r: num(pt.r, -360, 360, 0),
    a: num(pt.a, 0, 1, 1),
    c: Array.isArray(pt.c) ? pt.c.filter((x) => HEX.test(x)).slice(0, 4) : [],
    once: pt.once ? 1 : undefined,
    x: pt.x === undefined ? undefined : num(pt.x, -2, 2, 0),
    y: pt.y === undefined ? undefined : num(pt.y, -2, 2, 0),
  });
}

function cleanPart(model, id, given, base) {
  if (!isObject(given)) return base;
  const allowed = new Set([...fits(model, id), base.m]);
  const m = allowed.has(given.m) ? given.m : base.m;
  const grains = (MATERIALS[m]?.g || []).map((g) => g[0]);
  return only({
    ...(base.mark ? { mark: base.mark } : {}),
    c: HEX.test(given.c) ? given.c.toLowerCase() : base.c,
    m,
    g: grains.includes(given.g) ? given.g : given.m === base.m && given.g === base.g ? base.g : undefined,
    pt: cleanPattern(given.pt),
    gr:
      isObject(given.gr) && HEX.test(given.gr.c)
        ? only({
            c: given.gr.c.toLowerCase(),
            d: ['x', 'y', 'z'].includes(given.gr.d) ? given.gr.d : 'x',
            mid: num(given.gr.mid, 0, 1, 0.5),
            soft: num(given.gr.soft, 0, 1, 0.8),
            all: given.gr.all ? 1 : undefined,
          })
        : undefined,
    r: given.r === undefined ? undefined : num(given.r, 0, 1, undefined),
    l: given.l === undefined ? undefined : num(given.l, 0, 1, undefined),
    t: given.t === undefined ? undefined : num(given.t, 0.2, 4, undefined),
    k: given.k === undefined ? undefined : num(given.k, 0, 1, undefined),
  });
}

/**
 * Rebuild a design sent by a browser from known values only. Everything that is
 * priced or shown to the workshop passes through here.
 */
export function cleanDesign(product, given) {
  const model = useProduct(product);
  if (!isObject(given)) throw bad('The design is missing.');
  const look = Number.isInteger(given.look) && product.looks[given.look] ? given.look : 0;
  const base = newDesign(model, look);
  const parts = {};
  for (const id of partsOf(model)) {
    if (!base.parts[id]) continue;
    parts[id] = colourable(model, id) ? cleanPart(model, id, given.parts?.[id], base.parts[id]) : base.parts[id];
  }
  const build = { ...base.build };
  for (const key of product.engine.build || []) {
    const wanted = given.build?.[key];
    if (buildOpts(model, key).some((o) => o[0] === wanted)) build[key] = wanted;
  }
  const alt = {};
  if (isObject(given.alt))
    for (const id of Object.keys(parts)) {
      if (!isObject(given.alt[id])) continue;
      const slots = slotsOf(model, id);
      const row = {};
      for (const at of ['Li', 'Ro', 'Ri'])
        if (slots.includes(at) && isObject(given.alt[id][at])) row[at] = cleanPart(model, id, given.alt[id][at], parts[id]);
      if (Object.keys(row).length) alt[id] = row;
    }
  const kinds = ['name', 'initials', 'text', 'mark', 'amp', 'art'];
  const text = (Array.isArray(given.text) ? given.text : [])
    .slice(0, 8)
    .filter((t) => isObject(t) && kinds.includes(t.kind) && (Object.hasOwn(PLACES, t.place) || t.place === 'free'))
    .filter((t) => (t.kind === 'art' ? ART.test(t.src) : ['mark', 'amp'].includes(t.kind) || String(t.value || '').trim()))
    .map((t, i) =>
      only({
        id: String(t.id || 't' + i).replace(/[^\w-]/g, '').slice(0, 24) || 't' + i,
        kind: t.kind,
        value: ['name', 'initials', 'text'].includes(t.kind) ? String(t.value).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 24) : '',
        src: t.kind === 'art' ? t.src : undefined,
        font: fonts.has(t.font) ? t.font : FONTS[0][0],
        fin: ['print', 'foil', 'stitch', 'emboss', 'metal'].includes(t.fin) && MATERIALS[t.fin] ? t.fin : 'print',
        c: HEX.test(t.c) ? t.c.toLowerCase() : '#171717',
        place: t.place,
        shoe: ['L', 'R'].includes(t.shoe) ? t.shoe : undefined,
        size: num(t.size, 0.3, 3, 1),
        x: num(t.x, -1, 1, 0),
        y: num(t.y, -1, 1, 0),
        rot: num(t.rot, -180, 180, 0),
        at: t.place === 'free' && Array.isArray(t.at) ? t.at.slice(0, 8).map((n) => num(n, -10, 10, 0)) : undefined,
      }),
    );
  const z = given.patina?.z || {};
  const design = {
    ...base,
    name: String(given.name || '').replace(/[\u0000-\u001f<>]/g, '').slice(0, 60),
    parts,
    build,
    text,
    ...(Object.keys(alt).length ? { alt } : {}),
    polish: product.engine.fam === 'dress' ? !!given.polish : base.polish,
    patina:
      product.engine.fam === 'dress' && isObject(given.patina)
        ? {
            on: !!given.patina.on,
            c: HEX.test(given.patina.c) ? given.patina.c.toLowerCase() : base.patina.c,
            s: num(given.patina.s, 0, 1, base.patina.s),
            z: {
              toe: num(z.toe, 0, 1, base.patina.z.toe),
              heel: num(z.heel, 0, 1, base.patina.z.heel),
              low: num(z.low, 0, 1, base.patina.z.low),
              edge: num(z.edge, 0, 1, base.patina.z.edge),
            },
            cloud: num(given.patina.cloud, 0, 1, base.patina.cloud),
          }
        : base.patina,
  };
  return tidy(design, 1);
}

export const lookDesign = (product, look) => newDesign(useProduct(product), look);
/** Names of the materials a customer can choose for the main part. */
export function upperMaterials(product) {
  const model = useProduct(product);
  return fits(model, partsOf(model).find((p) => p === 'upper_body') || partsOf(model)[0]).map((m) => MATERIALS[m].n);
}
export function priceDesign(product, design) {
  useProduct(product);
  return { ...price(design), standard: isStandard(design) };
}
export function workshopSheet(product, order, item) {
  useProduct(product);
  return spec(
    { id: order.number, at: order.createdAt, customer: order.customer, ship: order.shipTo },
    { ref: String(item._id), design: item.design, size: item.size, width: item.width, qty: item.qty, note: item.note },
  );
}
export { placeText, toneOf, buildName };
