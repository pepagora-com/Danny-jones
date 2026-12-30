/**
 * Fill an empty database. Safe to run again: rows that exist are left alone, so
 * changes made in the admin stay. --reset-catalog writes products, categories,
 * materials and colour sets again from catalog.json.
 */
import fs from 'node:fs';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connect } from '../src/db.js';
import { Category, Coupon, Featured, Material, MessageTemplate, Page, Palette, Product, Setting, Staff } from '../src/models/index.js';
import { pages } from './pages.js';

const reset = process.argv.includes('--reset-catalog');
const data = JSON.parse(fs.readFileSync(new URL('./catalog.json', import.meta.url)));

export async function seed() {
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  const fill = async (M, rows, key, force = false) => {
    let n = 0;
    for (const row of rows) {
      const found = await M.findOne({ [key]: row[key] });
      if (found && !force) continue;
      const doc = found || new M();
      doc.set(row);
      await doc.save();
      n++;
    }
    console.log(`${M.modelName}: ${n} written, ${rows.length - n} kept`);
  };
  await fill(Category, data.categories, 'key', reset);
  await fill(Material, data.materials, 'key', reset);
  await fill(Palette, data.palettes, 'name', reset);
  await fill(Product, data.products, 'sku', reset);
  await fill(Featured, data.featured, 'key', reset);
  await fill(Page, data.pages, 'key');
  await fill(Page, pages, 'slug');
  await fill(MessageTemplate, data.messages, 'key');
  await fill(Coupon, data.coupons.map(({ on, used, ...c }) => ({ ...c, active: on })), 'code');
  const settings = { ...data.settings, charges: data.charges, content: data.content, payments: { cod: false, codMax: 15000 }, seo: { googleVerification: '', gtmId: '', gaId: '' } };
  for (const [key, value] of Object.entries(settings)) await Setting.updateOne({ _id: key }, { $setOnInsert: { value } }, { upsert: true });

  const { ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME } = process.env;
  if (!(await Staff.exists({ role: 'super' }))) {
    if (!ADMIN_EMAIL || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 10) console.warn('No administrator yet. Set ADMIN_EMAIL and ADMIN_PASSWORD (10 characters or more), or run "npm run admin".');
    else {
      await Staff.create({ name: ADMIN_NAME || 'Administrator', email: ADMIN_EMAIL, password: await bcrypt.hash(ADMIN_PASSWORD, 12), role: 'super' });
      console.log(`Administrator ${ADMIN_EMAIL} created.`);
    }
  }
}

if (process.argv[1]?.endsWith('seed.js')) {
  await connect();
  await seed();
  await mongoose.disconnect();
}
