import mongoose from 'mongoose';
import { config } from './config.js';
import { connect } from './db.js';
import { createApp } from './app.js';
import { expireUnpaid, settleRefunds } from './services/orders.js';
import { cleanUp } from './services/cleanup.js';

await connect();
const server = createApp().listen(config.port, config.host, () => {
  console.log(`API on http://${config.host}:${config.port}`);
  process.send?.('ready');
});

let busy = false;
const sweep = async () => {
  if (busy) return;
  busy = true;
  const step = (fn, text) => fn().then((n) => n && console.log(`${n} ${text}`)).catch((e) => console.error('sweep', e.message));
  await step(expireUnpaid, 'unpaid orders closed');
  await step(settleRefunds, 'refunds asked for again');
  busy = false;
};
const tidy = () => cleanUp().catch((e) => console.error('clean up', e.message));
const timer = setInterval(sweep, 2 * 6e4);
const daily = setInterval(tidy, 864e5);
sweep();
setTimeout(tidy, 10 * 6e4).unref();

const stop = () => {
  clearInterval(timer);
  clearInterval(daily);
  server.close(async () => {
    await mongoose.disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
