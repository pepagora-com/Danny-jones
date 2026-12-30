import mongoose from 'mongoose';
import { config } from './config.js';
import { connect } from './db.js';
import { createApp } from './app.js';
import { expireUnpaid } from './services/orders.js';

await connect();
const server = createApp().listen(config.port, config.host, () => {
  console.log(`API on http://${config.host}:${config.port}`);
  process.send?.('ready');
});

const sweep = () => expireUnpaid().then((n) => n && console.log(`${n} unpaid orders closed`)).catch((e) => console.error('sweep', e.message));
const timer = setInterval(sweep, 30 * 6e4);
sweep();

const stop = () => {
  clearInterval(timer);
  server.close(async () => {
    await mongoose.disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
