import express from 'express';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import mongoose from 'mongoose';
import { config } from './config.js';
import { customer, sameOrigin } from './middleware/auth.js';
import { HttpError } from './lib/errors.js';
import catalog from './routes/catalog.js';
import account from './routes/account.js';
import orders, { uploads } from './routes/orders.js';
import admin from './routes/admin/index.js';
import shopify from './routes/shopify.js';
import { razorpayWebhook } from './routes/webhook.js';

const limit = (max, minutes = 15, message = 'Too many tries. Wait a few minutes and try again.') =>
  rateLimit({ windowMs: minutes * 6e4, limit: max, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: message }, skip: () => process.env.NODE_ENV === 'test' });

export function createApp() {
  const app = express();
  app.set('trust proxy', 'loopback'); // Nginx on the same machine
  app.disable('x-powered-by');
  app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'same-site' } }));
  app.use(compression());

  app.get('/api/health', (req, res) => {
    const ok = mongoose.connection.readyState === 1;
    res.status(ok ? 200 : 503).json({ ok });
  });
  // The signature covers the exact bytes, so this route comes before the JSON parser
  app.post('/api/webhooks/razorpay', express.raw({ type: '*/*', limit: '1mb' }), razorpayWebhook);

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(sameOrigin);
  // Nginx serves this folder itself; Next.js reads it here when it makes smaller pictures
  // The cart of the Shopify shop, which is another website, shows the pictures of finished designs
  app.use('/uploads/designs', (req, res, next) => {
    res.set('Cross-Origin-Resource-Policy', 'cross-origin');
    next();
  });
  app.use('/uploads', express.static(config.uploadDir, { index: false, maxAge: '30d', immutable: true }));

  // The website reads these from this same machine while it builds pages
  app.use('/api/catalog/newsletter', limit(10));
  app.use('/api/catalog', catalog);

  app.post('/api/account/designs', limit(20));
  for (const path of ['login', 'register', 'confirm', 'forgot', 'reset', 'password', 'export', 'delete']) app.use(`/api/account/${path}`, limit(20));
  app.use('/api/account', customer, account);
  app.use('/api/orders/track', limit(20));
  app.use('/api/orders/quote', limit(600));
  app.post(['/api/orders/:number/open', '/api/orders/:number/code', '/api/orders/:number/confirm'], limit(30));
  app.post('/api/orders', limit(30));
  app.use('/api/orders', customer, orders);
  app.use('/api/uploads', limit(30), limit(150, 1440, 'You have uploaded many pictures today. Please go on tomorrow.'), uploads);
  app.use('/api/shopify', limit(20), limit(60, 1440, 'You have finished many designs today. Please go on tomorrow.'), shopify);
  app.use('/api/admin/login', limit(20));
  app.use('/api/admin', admin);

  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, fields: err.details });
    if (err.name === 'ValidationError')
      return res.status(400).json({ error: 'Some fields need your attention.', fields: Object.fromEntries(Object.entries(err.errors).map(([k, e]) => [k, e.name === 'CastError' ? 'Not valid' : e.message])) });
    if (err.name === 'CastError') return res.status(404).json({ error: 'Not found.' });
    if (err.name === 'VersionError') return res.status(409).json({ error: 'Someone else has just changed this. Load the page again.' });
    if (err.code === 11000) return res.status(409).json({ error: `This ${Object.keys(err.keyPattern || {})[0] || 'value'} is already in use.` });
    if (err.type?.startsWith('entity.')) return res.status(err.status || 400).json({ error: 'The request could not be read.' });
    console.error(new Date().toISOString(), req.method, req.path, err);
    res.status(500).json({ error: 'Something went wrong on our side. Please try again.' });
  });
  return app;
}
