import mongoose from 'mongoose';
import { config } from './config.js';

export async function connect(url = config.mongoUrl) {
  mongoose.set('strictQuery', true);
  mongoose.set('sanitizeFilter', false); // filters are built by hand from plain text, see lib/util text()
  await mongoose.connect(url, { maxPoolSize: 20, serverSelectionTimeoutMS: 10000 });
  return mongoose;
}
