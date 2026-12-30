import path from 'node:path';

const env = process.env;
const production = env.NODE_ENV === 'production';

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
  razorpay: {
    keyId: env.RAZORPAY_KEY_ID || '',
    keySecret: env.RAZORPAY_KEY_SECRET || '',
    webhookSecret: env.RAZORPAY_WEBHOOK_SECRET || '',
  },
  mail: {
    host: env.SMTP_HOST || '',
    port: Number(env.SMTP_PORT || 587),
    user: env.SMTP_USER || '',
    pass: env.SMTP_PASS || '',
    from: env.MAIL_FROM || 'Danny & Jones <no-reply@localhost>',
  },
};

if (production) {
  const weak = ['jwtSecret', 'revalidateSecret'].filter((k) => config[k].length < 32);
  if (weak.length) throw new Error(`Set a random value of 32 characters or more for: ${weak.join(', ')}`);
}
