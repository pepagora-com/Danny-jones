/** Create an administrator or give one a new password and a new authenticator app: npm run admin -- name@example.com "New password" "Name" */
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connect } from '../src/db.js';
import { Staff } from '../src/models/index.js';

const [email, password, name] = process.argv.slice(2);
if (!email || !password || password.length < 10) {
  console.error('Use: npm run admin -- email password "Name"   (password of 10 characters or more)');
  process.exit(1);
}
await connect();
await Staff.findOneAndUpdate(
  { email: email.toLowerCase() },
  { $set: { password: await bcrypt.hash(password, 12), role: 'super', active: true, mustChange: false, twoStep: false }, $unset: { two: 1 }, $inc: { session: 1 }, $setOnInsert: { name: name || 'Administrator' } },
  { upsert: true },
);
console.log(`Administrator ${email} is ready.`);
await mongoose.disconnect();
