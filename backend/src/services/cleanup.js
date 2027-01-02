/** Daily: remove what visitors left behind and nobody uses. Pictures of the shop itself are never touched. */
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config.js';
import { Customer, Design, Order } from '../models/index.js';

const PICTURE = /\/uploads\/((?:artwork|previews)\/[a-f0-9]{24}\.webp)/g;
const before = (days) => new Date(Date.now() - days * 864e5);

export async function cleanUp({ designs = 180, pictures = 90, accounts = 7 } = {}) {
  const done = { designs: 0, accounts: 0, pictures: 0 };
  done.designs = (await Design.deleteMany({ customer: null, shopify: null, createdAt: { $lt: before(designs) } })).deletedCount;
  done.accounts = (await Customer.deleteMany({ verified: false, updatedAt: { $lt: before(accounts) } })).deletedCount;

  const old = [];
  for (const folder of ['artwork', 'previews'])
    for (const name of await fs.readdir(path.join(config.uploadDir, folder)).catch(() => [])) {
      const at = await fs.stat(path.join(config.uploadDir, folder, name)).catch(() => null);
      if (at?.isFile() && at.mtime < before(pictures)) old.push(`${folder}/${name}`);
    }
  if (old.length) {
    const used = new Set();
    const note = (row) => { for (const m of JSON.stringify(row).matchAll(PICTURE)) used.add(m[1]); };
    for await (const o of Order.find().select('items.image items.design').lean().cursor()) note(o);
    for await (const d of Design.find().select('image design').lean().cursor()) note(d);
    for (const f of old)
      if (!used.has(f)) {
        await fs.unlink(path.join(config.uploadDir, f)).catch(() => {});
        done.pictures++;
      }
  }
  return done;
}
