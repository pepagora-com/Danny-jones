#!/usr/bin/env bash
# Install, build and (re)start. Run after every change of the code or of an .env file:
#   sudo bash /var/www/danny-jones/app/deploy/deploy.sh
# "danny" builds, "dj-api" and "dj-web" run. None of them can change the scripts and services here.
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Run with sudo"; exit 1; }
cd "$(dirname "$0")/.."
APP="$PWD"
as() { local who="$1"; shift; runuser -u "$who" -- env HOME="/home/danny" NEXT_TELEMETRY_DISABLED=1 "$@"; }
answers() { for _ in $(seq 30); do curl -fs -o /dev/null "$1" && return 0; sleep 1; done; echo "$2"; exit 1; }

chown root:root "$APP"; chown -R root:root deploy
chown -R danny:danny backend frontend
chown root:dj-api backend/.env; chown danny:dj-web frontend/.env.local
chmod 640 backend/.env frontend/.env.local
install -m 644 deploy/dj-api.service deploy/dj-web.service /etc/systemd/system/
systemctl daemon-reload

(cd backend && as danny npm ci --omit=dev --no-audit --no-fund && as dj-api node --env-file=.env seed/seed.js)
systemctl enable -q dj-api dj-web
systemctl restart dj-api
# The build reads the products from the API, so the API has to answer first
answers http://127.0.0.1:4000/api/health "The API does not answer. See: journalctl -u dj-api -n 50"

(cd frontend && as danny npm ci --no-audit --no-fund && as danny npm run build)
# The running website keeps new versions of pages and pictures in this folder
chgrp -R dj-web frontend/.next
chmod -R g+rwX frontend/.next
systemctl restart dj-web
answers http://127.0.0.1:3000/ "The website does not answer. See: journalctl -u dj-web -n 50"
echo "The shop is running."
