#!/usr/bin/env bash
# Install, build and (re)start. Run after every change of the code or of an .env file:
#   sudo -H -u danny bash /var/www/danny-jones/app/deploy/deploy.sh
set -euo pipefail
cd "$(dirname "$0")/.."
export NEXT_TELEMETRY_DISABLED=1

(cd backend && npm ci --omit=dev --no-audit --no-fund && npm run seed)
pm2 startOrReload deploy/ecosystem.config.cjs --only dj-api --update-env

# The build reads the products from the API, so the API has to answer first
for i in $(seq 30); do curl -fs http://127.0.0.1:4000/api/health >/dev/null && break; [ "$i" = 30 ] && { echo "The API does not answer. See: pm2 logs dj-api"; exit 1; }; sleep 1; done

(cd frontend && npm ci --no-audit --no-fund && npm run build)
pm2 startOrRestart deploy/ecosystem.config.cjs --only dj-web --update-env
pm2 save >/dev/null
for i in $(seq 30); do curl -fs -o /dev/null http://127.0.0.1:3000/ && { echo "The shop is running."; exit 0; }; sleep 1; done
echo "The website does not answer. See: pm2 logs dj-web"; exit 1
