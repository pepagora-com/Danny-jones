import path from 'node:path';

const env = process.env;
// Everything that is not clearly marked as a trial is treated as the live shop
const production = !['development', 'test'].includes(env.NODE_ENV);

export const config = {
  production,
  port: Number(env.PORT || 4000),
  host: env.HOST || '127.0.0.1',
  siteUrl: (env.SITE_URL || 'http://localhost:3000').replace(/\/+$/, ''),
  mongoUrl: env.MONGO_URL || 'mongodb://127.0.0.1:27017/danny_jones',
  jwtSecret: env.JWT_SECRET || (production ? '' : 'dev-only-secret-not-for-production'),
  frontendUrl: (env.FRONTEND_URL || 'http://127.0.0.1:3000').replace(/\/+$/, ''),
  revalidateSecret: env.REVALIDATE_SECRET || (production ? '' : 'dev'),
  uploadDir: path.resolve(env.UPLOAD_DIR || './uploads'),
  allowTestPayments: env.ALLOW_TEST_PAYMENTS === 'true',
  /** Staff need a code from an authenticator app. Can be switched off for development only */
  twoStep: production || env.STAFF_TWO_STEP !== 'false',
  checkLeaked: production && env.CHECK_LEAKED_PASSWORDS !== 'false',
  /** Minutes an unpaid online order keeps its stock and coupon */
  holdMinutes: Number(env.HOLD_MINUTES || 30),
  limits: {
    signIn: Number(env.MAX_SIGN_INS || 8),
    /** Unpaid orders at the same time, for one customer and for one internet address */
    openOrders: Number(env.MAX_OPEN_ORDERS || 3),
    openVisitor: Number(env.MAX_OPEN_ORDERS_VISITOR || 8),
  },
  razorpay: {
    keyId: env.RAZORPAY_KEY_ID || '',
    keySecret: env.RAZORPAY_KEY_SECRET || '',
    webhookSecret: env.RAZORPAY_WEBHOOK_SECRET || '',
  },
  /** The shop on Shopify that opens our designer. Off without a store; pictures stay on this server without id and secret */
  shopify: {
    store: (env.SHOPIFY_STORE || '').trim().toLowerCase(),
    clientId: env.SHOPIFY_CLIENT_ID || '',
    clientSecret: env.SHOPIFY_CLIENT_SECRET || '',
  },
  mail: {
    host: env.SMTP_HOST || '',
    port: Number(env.SMTP_PORT || 587),
    user: env.SMTP_USER || '',
    pass: env.SMTP_PASS || '',
    from: env.MAIL_FROM || 'Danny & Jones <no-reply@localhost>',
  },
};

if (config.shopify.store && !/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(config.shopify.store)) throw new Error('SHOPIFY_STORE must look like your-store.myshopify.com');

if (production) {
  if (config.allowTestPayments) throw new Error('Test payments are on. Set ALLOW_TEST_PAYMENTS=false. For a trial use the test keys of Razorpay, or NODE_ENV=development on your own computer.');
  const weak = ['jwtSecret', 'revalidateSecret'].filter((k) => config[k].length < 32);
  if (weak.length) throw new Error(`Set a random value of 32 characters or more for: ${weak.join(', ')}. On your own computer set NODE_ENV=development instead.`);
}
