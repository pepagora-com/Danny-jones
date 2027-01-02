/** Uploads of the shop: 3D files, own materials and textures, and every picture on the website. */
import { Router } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { Featured, Material, Picture, Product, Setting } from '../../models/index.js';
import { FIT } from '../../engine/design-engine.js';
import { need } from '../../middleware/auth.js';
import { bad, denied, missing, parse } from '../../lib/errors.js';
import { token } from '../../lib/util.js';
import { receiveModel, saveModel } from '../../services/model3d.js';
import { forgetShop, shop } from '../../services/settings.js';
import { record, refreshSite } from '../../services/site.js';

const r = Router();
export const PICTURE_URL = /^\/uploads\/shop\/[a-f0-9]{24}\.webp$/;
const id = (v) => {
  if (!mongoose.isValidObjectId(v)) throw missing();
  return v;
};

/* ---------------- 3D files ---------------- */
r.post('/models', need('shoes'), async (req, res) => {
  await new Promise((ok, no) => receiveModel(req, res, (e) => (e ? no(bad('This 3D file is over 40 MB or could not be read.')) : ok())));
  const done = await saveModel(req.file);
  record(req, 'Uploaded a 3D file', done.url);
  res.status(201).json(done);
});

/* ---------------- Own materials ---------------- */
const materialSchema = z.object({
  name: z.string().trim().min(2, 'Enter a name').max(60),
  note: z.string().trim().max(60).default('Our own material'),
  base: z.enum(FIT.up, 'Choose what it feels like'),
  charge: z.number('Enter a price').min(0).max(1e6),
  scale: z.number().min(0.1, 'From 10 %').max(2, 'Up to 200 %'),
});
export function checkOwnMaterial(b) {
  Object.assign(b, parse(materialSchema, b), { grains: [] });
}
r.post('/materials/own', need('shoes'), async (req, res) => {
  const texture = parse(z.string().regex(PICTURE_URL, 'Upload a picture first'), req.body.texture);
  const row = await Material.create({ ...parse(materialSchema, req.body), key: `own-${token(6)}`, own: true, texture, order: 1000 });
  forgetShop();
  record(req, 'Added material', row.name);
  await refreshSite('catalog');
  res.status(201).json({ row });
});
r.delete('/materials/own/:id', need('shoes'), async (req, res) => {
  // Kept in the database: orders in production still name it
  const row = await Material.findOneAndUpdate({ _id: id(req.params.id), own: true, removed: { $ne: true } }, { $set: { removed: true, active: false } });
  if (!row) throw missing('This material');
  forgetShop();
  record(req, 'Removed material', row.name);
  await refreshSite('catalog');
  res.json({ ok: true });
});

/* ---------------- Textures and the picture library ---------------- */
const KIND = { texture: 'shoes', library: 'shoes content' };
const allow = (req, kind) => {
  if (!KIND[kind].split(' ').some((x) => req.can(x))) throw denied();
};
const kindSchema = z.enum(Object.keys(KIND));
r.get('/library/:kind', need('shoes', 'content'), async (req, res) => {
  const kind = parse(kindSchema, req.params.kind);
  allow(req, kind);
  res.json({ rows: await Picture.find({ kind, removed: false }).sort('-createdAt').limit(500).lean() });
});
r.post('/library/:kind', need('shoes', 'content'), async (req, res) => {
  const kind = parse(kindSchema, req.params.kind);
  allow(req, kind);
  const d = parse(z.object({ name: z.string().trim().min(1, 'Enter a name').max(60), url: z.string().regex(PICTURE_URL, 'Upload a picture first'), width: z.number().int().min(1).optional(), height: z.number().int().min(1).optional() }), req.body);
  const row = await Picture.create({ ...d, kind });
  if (kind === 'texture') await changed();
  record(req, kind === 'texture' ? 'Added texture' : 'Added picture', row.name);
  res.status(201).json({ row });
});
r.put('/library/:kind/:id', need('shoes', 'content'), async (req, res) => {
  const kind = parse(kindSchema, req.params.kind);
  allow(req, kind);
  const d = parse(z.object({ name: z.string().trim().min(1, 'Enter a name').max(60) }), req.body);
  const row = await Picture.findOneAndUpdate({ _id: id(req.params.id), kind, removed: false }, { $set: d });
  if (!row) throw missing('This picture');
  if (kind === 'texture') await changed();
  record(req, 'Renamed picture', d.name);
  res.json({ ok: true });
});
r.delete('/library/:kind/:id', need('shoes', 'content'), async (req, res) => {
  const kind = parse(kindSchema, req.params.kind);
  allow(req, kind);
  // The file stays, because a page or an order may still show it
  const row = await Picture.findOneAndUpdate({ _id: id(req.params.id), kind, removed: false }, { $set: { removed: true } });
  if (!row) throw missing('This picture');
  if (kind === 'texture') await changed();
  record(req, kind === 'texture' ? 'Removed texture' : 'Removed picture', row.name);
  res.json({ ok: true });
});
async function changed() {
  forgetShop();
  await refreshSite('catalog');
}

/* ---------------- Every picture on the website ---------------- */
/** Pictures inside the texts of the website: page, section, field, name. */
export const CONTENT_PICTURES = [
  ['home', 'hero', 'img', 'Opening, in place of the 3D shoe'],
  ['home', 'apart', 'img', 'What you can change'],
  ['home', 'sets', 'i1', 'Collections, first'],
  ['home', 'sets', 'i2', 'Collections, second'],
  ['home', 'sets', 'i3', 'Collections, third'],
  ['home', 'sets', 'i4', 'Collections, fourth'],
  ['home', 'story', 'img', 'Our story'],
];

/** Remember the picture the shop came with, so it can be put back. Only the first change counts. */
export async function keepFirst(slot, now, next) {
  if (next === undefined || (now || '') === next) return;
  await Setting.updateOne({ _id: 'pictures' }, { $setOnInsert: { value: {} } }, { upsert: true });
  await Setting.updateOne({ _id: 'pictures', [`value.${slot}`]: { $exists: false } }, { $set: { [`value.${slot}`]: now || '' } });
}

/** One place on the website: how to read it and how to change it. */
async function place(slot) {
  const [kind, a, b, c] = slot.split(':');
  if (kind === 'look' && mongoose.isValidObjectId(a) && /^\d{1,2}$/.test(b)) {
    const p = await Product.findById(a);
    const look = p?.looks[+b];
    if (look) return { right: 'shoes', name: `${p.name}, ${look.name}`, tags: ['catalog', 'site'], now: look.image, set: (d) => { Object.assign(look, d); return p.save(); } };
  }
  if (kind === 'featured') {
    const f = await Featured.findOne({ key: String(a) });
    if (f) return { right: 'content', name: f.name, tags: 'catalog', now: f.image, set: (d) => f.set(d).save() };
  }
  const known = kind === 'content' && CONTENT_PICTURES.find((x) => x[0] === a && x[1] === b && x[2] === c);
  if (known) {
    const { settings } = await shop();
    const at = `value.${a}.${b}.${c}`;
    return {
      right: 'content', name: known[3], tags: ['site', 'catalog'], now: settings.content?.[a]?.[b]?.[c],
      set: (d) => Setting.updateOne({ _id: 'content' }, { $set: { ...(d.image === undefined ? {} : { [at]: d.image }), ...(d.alt === undefined ? {} : { [`${at}Alt`]: d.alt }) } }),
    };
  }
  throw missing('This picture');
}

r.get('/site-pictures', need('shoes', 'content'), async (req, res) => {
  const [{ settings }, products, featured, kept] = await Promise.all([
    shop(),
    req.can('shoes') ? Product.find({ kind: 'custom' }).sort('order').select('name looks.name looks.image looks.alt').lean() : [],
    req.can('content') ? Featured.find().sort('order').select('key name image alt').lean() : [],
    Setting.findById('pictures').lean(),
  ]);
  const first = kept?.value || {};
  const row = (slot, name, url, alt) => ({ slot, name, url: url || '', alt: alt || '', changed: first[slot] !== undefined && first[slot] !== (url || '') });
  res.json({
    groups: [
      ...(req.can('content')
        ? [
            { key: 'home', name: 'Home page', rows: CONTENT_PICTURES.map(([a, b, c, name]) => row(`content:${a}:${b}:${c}`, name, settings.content?.[a]?.[b]?.[c], settings.content?.[a]?.[b]?.[`${c}Alt`])) },
            { key: 'featured', name: 'Featured designs', rows: featured.map((f) => row(`featured:${f.key}`, f.name, f.image, f.alt)) },
          ]
        : []),
      ...products.map((p) => ({ key: String(p._id), name: p.name, rows: p.looks.map((l, i) => row(`look:${p._id}:${i}`, l.name, l.image, l.alt)) })),
    ],
  });
});
r.put('/site-pictures/:slot', need('shoes', 'content'), async (req, res) => {
  const d = parse(z.object({ url: z.string().regex(PICTURE_URL, 'Upload a picture first').optional(), alt: z.string().trim().max(200).optional(), first: z.literal(true).optional() }), req.body);
  const { slot } = req.params;
  const at = await place(slot);
  if (!req.can(at.right)) throw denied();
  let image = d.url;
  if (d.first) {
    image = (await Setting.findById('pictures').lean())?.value?.[slot];
    if (image === undefined) throw bad('This is still the first picture.');
  } else if (image) await keepFirst(slot, at.now, image);
  await at.set({ ...(image === undefined ? {} : { image }), ...(d.alt === undefined ? {} : { alt: d.alt }) });
  forgetShop();
  record(req, d.first ? 'Put a picture back' : 'Changed a picture', at.name);
  await refreshSite(at.tags);
  res.json({ ok: true, url: image ?? at.now });
});

export default r;
