/** The designer as a part of the Shopify shop: keep the finished design and describe it for the cart. */
import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { Design, Product } from '../models/index.js';
import { HttpError, bad, missing, parse } from '../lib/errors.js';
import { token } from '../lib/util.js';
import { cleanDesign, workshopSheet } from '../services/designs.js';
import { sizeText } from '../services/pricing.js';
import { shop } from '../services/settings.js';
import { saveFiles, shopifyFiles, shopifyOn } from '../services/shopify.js';
import { keepPicture, receiveViews } from '../services/uploads.js';

const r = Router();
const VIEWS = { right: 'Outer side', left: 'Inner side', front: 'Front', back: 'Back', top: 'Top', sole: 'Sole', quarter: 'Angle' };
const input = z.object({
  product: z.string().max(80),
  design: z.record(z.string(), z.any()),
  size: z.union([z.string().max(20), z.number()]),
  width: z.string().max(4).optional().default(''),
  note: z.string().trim().max(500).optional().default(''),
  shopifyProduct: z.string().regex(/^\d{1,20}$/).optional(),
  shopifyVariant: z.string().regex(/^\d{1,20}$/),
  views: z.array(z.enum(Object.keys(VIEWS))).min(1).max(7),
});

const full = (path) => (path ? new URL(path, config.siteUrl).href : '');
const part = (c) =>
  `${c.component}: ${[c.material, c.grain].filter(Boolean).join(', ')}, ${c.colour.name} ${c.colour.hex}` +
  (c.gradient ? `, fading to ${c.gradient.to}` : '') +
  (c.pattern ? `, ${c.pattern.type}${c.pattern.colours.length ? ` ${c.pattern.colours.join(' ')}` : ''}${c.pattern.file ? ` ${full(c.pattern.file)}` : ''}` : '');

/**
 * Lines for the cart and the order. Shopify hides names that begin with _ from the customer
 * and shows them to staff on the order.
 */
export function orderLines(product, row) {
  const { size, width, note, pictures } = row.shopify;
  const s = workshopSheet(product, { number: row.code, createdAt: row.createdAt || new Date() }, { _id: row.code, design: row.design, size, width, qty: 1, note });
  const groups = {};
  for (const c of s.components) (groups[c.group] ||= []).push(part(c));
  const f = s.finishes;
  const lines = {
    Design: row.name,
    Size: sizeText(product, size, width),
    '_Design code': row.code,
    '_Open design': full(`/studio/${product.slug}?design=${row.code}`),
    '_Shoe model': product.name,
    ...Object.fromEntries(pictures.map((p) => [`_Picture ${VIEWS[p.view].toLowerCase()}`, full(p.url)])),
    ...Object.fromEntries(Object.entries(groups).map(([k, v]) => [`_${k}`, v.join('; ')])),
    _Build: Object.values(s.build).map((b) => `${b.label}: ${b.value}`).join('; '),
    _Finish: [f.hand_burnish && `Hand burnish ${f.hand_burnish.strength.toLowerCase()} ${f.hand_burnish.colour}`, f.toe_polish && 'Extra toe polish'].filter(Boolean).join('; '),
    _Personalisation: s.personalisation.map((t) => [`${t.type}${t.text ? ` "${t.text}"` : ''}`, t.typeface, t.method, t.colour, t.position, t.shoe, full(t.file)].filter(Boolean).join(', ')).join('; '),
    '_Left and right': s.pair,
    _Note: note,
  };
  return Object.fromEntries(Object.entries(lines).filter(([, v]) => v));
}

r.post('/designs', async (req, res) => {
  if (!shopifyOn()) throw missing('This page');
  await new Promise((ok, no) => receiveViews(req, res, (e) => (e ? no(bad('The pictures of your design could not be read. Please try again.')) : ok())));
  let given;
  try {
    given = JSON.parse(req.body?.data);
  } catch {
    throw bad('The design is missing.');
  }
  const d = parse(input, given);
  const files = req.files || [];
  if (files.length !== d.views.length || new Set(d.views).size !== d.views.length) throw bad('A picture of your design is missing. Please try again.');
  await shop();
  const p = await Product.findOne({ slug: d.product, active: true, kind: 'custom' }).lean();
  if (!p) throw missing('This shoe');
  if (!p.sizes.map(String).includes(String(d.size))) throw bad('Choose a size.');
  const width = p.widths?.includes(d.width) ? d.width : p.widths?.[0] || '';
  const design = cleanDesign(p, d.design);

  const code = token(6);
  const name = design.name || `My ${p.nick || p.name}`;
  const saved = [];
  for (const file of files) saved.push(await keepPicture(file, 'designs', 2400));
  let pictures = saved.map((s, i) => ({ view: d.views[i], url: s.url }));
  if (shopifyFiles()) {
    try {
      // The library is open to everybody with the address, so no name of a person goes into it
      const stored = await saveFiles(saved.map((s, i) => ({ name: `design-${code}-${d.views[i]}.webp`, alt: `${p.name}, ${VIEWS[d.views[i]].toLowerCase()}`, data: s.data })));
      pictures = pictures.map((x, i) => ({ ...x, url: stored[i].url, file: stored[i].id }));
    } catch (e) {
      console.error('shopify files', e.message);
      throw new HttpError(502, 'Your design could not be saved in the shop. Please try again in a moment.');
    }
  }
  const row = await Design.create({
    code, product: p._id, name, design, image: saved[0].url,
    shopify: { product: d.shopifyProduct, variant: d.shopifyVariant, size: String(d.size), width, note: d.note, pictures },
  });
  res.status(201).json({ code, lines: orderLines(p, row) });
});

export default r;
