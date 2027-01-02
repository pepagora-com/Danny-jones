# Danny & Jones: shop, 3D designer and admin

This branch holds only this README. The shop's code is in the two branches below.

| Branch | What it is for | Deployed to |
| --- | --- | --- |
| [`dev`](https://github.com/pepagora-com/Danny-jones/tree/dev) | Development. New work and testing happen here. | Stage: https://stage-dannyjones.pepagora.org (login required) |
| [`prod`](https://github.com/pepagora-com/Danny-jones/tree/prod) | Production. Only finished, tested code for the live shop goes here. | Production: the client's domain (to be set up) |

The full documentation (folders, settings, payments, email, safety, how it hangs together) is in the
[README on `dev`](https://github.com/pepagora-com/Danny-jones/blob/dev/README.md).

## Start working

Node.js 22 or newer and a MongoDB on port 27017.

```bash
git clone -b dev https://github.com/pepagora-com/Danny-jones.git
cd Danny-jones/backend && cp .env.example .env   # set NODE_ENV=development, see the README on dev
npm install && npm run seed && npm run dev         # API on http://localhost:4000
cd ../frontend && cp .env.example .env.local
npm install && npm run dev                         # website on http://localhost:3000
```

## Pull requests

Open pull requests **into `dev`**, not into `main`.

## Release to production

When the work on `dev` is tested on stage, open a pull request from `dev` into `prod`.

> **Never merge `main` into `dev` or `prod`.** The shop's code was removed from `main`, so merging it would delete the code there too.
