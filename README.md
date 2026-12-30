# Danny & Jones: shop, 3D designer and admin

| Folder | What it is |
| --- | --- |
| `frontend/` | Website and admin panel. Next.js 16, React 19. No database access: it only talks to the API |
| `backend/` | API. Node.js, Express 5, Mongoose. Owns all data, prices, payments and rights |
| `deploy/` | Nginx, PM2, scripts for an Ubuntu EC2 machine, nightly backup |

Products, looks, sizes, prices, materials, extra charges, colour sets, categories, pages, texts, email texts, coupons and settings all live in MongoDB and are changed in the admin. A change shows on the website at once.

## Put it on EC2

1. Start an **Ubuntu 24.04** machine, `t3.medium` (4 GB) or larger, with a 30 GB disk and an Elastic IP.
2. Security group: open 80 and 443 to everyone, 22 only to your own address. Do **not** open 27017, 3000 or 4000.
3. In your DNS, point `www.yourdomain.com` and `yourdomain.com` to the Elastic IP.
4. Copy this folder to the machine and run:

```bash
sudo bash deploy/setup-server.sh www.yourdomain.com you@yourdomain.com
```

It installs Node.js, MongoDB (with a password, reachable only from the machine), Nginx, PM2 and an https certificate, makes all secrets, loads the 33 products and starts the shop. At the end it tells you where the first admin password is.

5. Sign in at `/admin`. The overview lists what is still missing before the shop can open.

### Payment and email

Edit `/var/www/danny-jones/app/backend/.env`, then run the deploy script below.

- **Razorpay**: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`. In the Razorpay dashboard set payments to be captured automatically, and add the webhook `https://www.yourdomain.com/api/webhooks/razorpay` with the events `payment.captured`, `payment.failed` and `order.paid`. Put its secret into `RAZORPAY_WEBHOOK_SECRET`.
- **Email**: any SMTP service, such as Amazon SES. Without it, messages are only listed in the admin.
- For a trial without money set `ALLOW_TEST_PAYMENTS=true`. Set it back to `false` before you open.

### New version, restart, logs

```bash
sudo rsync -a --delete --exclude node_modules --exclude .next --exclude .env --exclude .env.local ./ /var/www/danny-jones/app/
sudo chown -R danny:danny /var/www/danny-jones/app
sudo -H -u danny bash /var/www/danny-jones/app/deploy/deploy.sh
sudo -H -u danny pm2 logs
```

Backups are made every night at 2:15 server time (UTC) into `/var/backups/danny-jones` and kept for 14 days. Copy them to S3 as well: a backup on the same machine does not help if the machine is lost.

Lost the admin password: `cd backend && sudo -H -u danny npm run admin -- you@yourdomain.com "a new password"`

## Work on it on your own computer

Node.js 20.9 or newer and a MongoDB on port 27017.

```bash
cd backend  && cp .env.example .env            # NODE_ENV=development, MONGO_URL=mongodb://127.0.0.1:27017/danny_jones,
                                               # SITE_URL=http://localhost:3000, UPLOAD_DIR=./uploads, ADMIN_..., ALLOW_TEST_PAYMENTS=true
npm install && npm run seed && npm run dev     # http://localhost:4000
cd ../frontend && cp .env.example .env.local   # SITE_URL=http://localhost:3000, REVALIDATE_SECRET=dev
npm install && npm run dev                     # http://localhost:3000
cd ../backend && npm test                      # uses its own database, danny_jones_test
```

## Life of an order

`Order received → Payment verified → Design approved → Production queued → Production started → Quality check → Packaging → Ready for dispatch → Shipped → Delivered`

- An unpaid order cannot go into production, except with cash on delivery. An order cannot be shipped without a parcel.
- Online orders that stay unpaid for a day are closed. Cancelling gives stock and coupon back, once.
- Returns: `Asked for → Approved → Pickup booked → Back at the shop → Checked → Refunded, Replaced or Declined`
- The customer gets a message at each important step and can follow, pay, cancel or return the order on its own page.

Staff roles: Super admin, Operations, Orders, Production, Catalogue, Shipping, Support. The API enforces them: the workshop, for example, never receives prices or phone numbers.

## How it hangs together

- **Prices**: the browser sends the design, never a price. `backend/src/services/designs.js` rebuilds it from known values and `pricing.js` prices it.
- **Design engine**: `backend/src/engine/design-engine.js` holds the rules of the designer. After a change run `npm run sync:engine` in `frontend/`, so that both sides stay the same.
- **3D**: `frontend/public/engine/` has the viewer (`dj3d.js`, three.js inside), one mesh per shoe and the material pictures. It loads only when somebody opens the 3D view. A really new shape of shoe needs a new mesh; a new product on an existing shape is made in the admin with "Add a product".
- **Search engines**: ready made HTML for every page, one address per page, product, breadcrumb, shop and question data, `/sitemap.xml` with pictures, `/robots.txt`, and a product feed for Google Merchant Center at `/feeds/google.xml`. Bag, checkout, account, orders, studio and admin are kept out of the index.

## After going live

1. Google Search Console: put the code into Settings, Google, then hand in `sitemap.xml`.
2. Merchant Center: add `/feeds/google.xml` as a scheduled feed.
3. Check a product page with Google's Rich Results Test.
