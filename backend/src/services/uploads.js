import fs from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import sharp from 'sharp';
import { config } from '../config.js';
import { bad } from '../lib/errors.js';
import { token } from '../lib/util.js';

sharp.concurrency(1); // small EC2 machines
const FORMATS = ['png', 'jpeg', 'webp', 'avif', 'heif'];

export const receive = multer({ storage: multer.memoryStorage(), limits: { fileSize: 12 * 1024 * 1024, files: 1 } }).single('file');

/** Every upload is decoded and written again as WebP, so nothing but a picture gets through. */
export async function savePicture(file, folder, max) {
  if (!file) throw bad('Choose a picture.');
  try {
    const image = sharp(file.buffer, { limitInputPixels: 50e6 });
    const meta = await image.metadata();
    if (!FORMATS.includes(meta.format)) throw new Error('format');
    const { data, info } = await image
      .rotate()
      .resize({ width: max, height: max, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 86 })
      .toBuffer({ resolveWithObject: true });
    const name = `${token(12)}.webp`;
    await fs.mkdir(path.join(config.uploadDir, folder), { recursive: true });
    await fs.writeFile(path.join(config.uploadDir, folder, name), data);
    return { url: `/uploads/${folder}/${name}`, width: info.width, height: info.height };
  } catch (e) {
    if (e.code) throw e; // disk problems are ours
    throw bad('This file could not be read. Use a PNG, JPG or WebP picture.');
  }
}
