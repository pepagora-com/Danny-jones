#!/usr/bin/env bash
# Prepare a new Ubuntu 22.04 or 24.04 EC2 machine. Run once, as root:
#   sudo bash deploy/setup-server.sh www.example.com you@example.com
set -euo pipefail
DOMAIN="${1:?Give the domain, for example www.example.com}"
EMAIL="${2:?Give an email address for the https certificate}"
[ "$(id -u)" = 0 ] || { echo "Run with sudo"; exit 1; }
BARE="${DOMAIN#www.}"
[ "$BARE" = "$DOMAIN" ] && BARE="www.$DOMAIN"
APP=/var/www/danny-jones/app
HERE="$(cd "$(dirname "$0")/.." && pwd)"
. /etc/os-release

echo "== Swap, so that small machines can build"
if ! swapon --show | grep -q .; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "== Node.js 22, MongoDB 8.0, Nginx, Certbot"
apt-get update -q
apt-get install -yq curl gnupg nginx certbot python3-certbot-nginx rsync ufw openssl unattended-upgrades
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
curl -fsSL https://www.mongodb.org/static/pgp/server-8.0.asc | gpg --dearmor --yes -o /usr/share/keyrings/mongodb-server-8.0.gpg
echo "deb [arch=amd64,arm64 signed-by=/usr/share/keyrings/mongodb-server-8.0.gpg] https://repo.mongodb.org/apt/ubuntu ${VERSION_CODENAME}/mongodb-org/8.0 multiverse" > /etc/apt/sources.list.d/mongodb-org-8.0.list
apt-get update -q
apt-get install -yq nodejs mongodb-org
systemctl enable -q --now unattended-upgrades

echo "== Users and folders"
# danny builds the shop; the API and the website each run as a user without a login
id danny >/dev/null 2>&1 || useradd --system --create-home --shell /usr/sbin/nologin danny
for u in dj-api dj-web; do id "$u" >/dev/null 2>&1 || useradd --system --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin "$u"; done
mkdir -p "$APP" /var/www/danny-jones/uploads /var/backups/danny-jones
rsync -a --delete --exclude node_modules --exclude .next --exclude '.env' --exclude '.env.local' "$HERE/" "$APP/"
chown root:root /var/www/danny-jones
chown -R dj-api:dj-api /var/www/danny-jones/uploads
chown -R root:root /var/backups/danny-jones
chmod 700 /var/backups/danny-jones
chmod 755 /var/www/danny-jones /var/www/danny-jones/uploads

echo "== MongoDB with a password, only for this machine"
systemctl enable --now mongod
for _ in $(seq 30); do mongosh --quiet --eval 'db.runCommand({ping:1}).ok' >/dev/null 2>&1 && break; sleep 1; done
if [ ! -f "$APP/backend/.env" ]; then
  DB_PASS="$(openssl rand -hex 24)"
  ADMIN_PASS="$(openssl rand -base64 15 | tr -d '/+=')"
  SECRET="$(openssl rand -hex 32)"
  DB_PASS="$DB_PASS" mongosh --quiet --eval '
    const d = db.getSiblingDB("danny_jones"), roles = [{ role: "readWrite", db: "danny_jones" }];
    d.getUser("djshop") ? d.updateUser("djshop", { pwd: process.env.DB_PASS, roles }) : d.createUser({ user: "djshop", pwd: process.env.DB_PASS, roles });'
  umask 077
  sed -e "s|^SITE_URL=.*|SITE_URL=https://$DOMAIN|" \
      -e "s|CHANGE_ME|$DB_PASS|" \
      -e "s|^JWT_SECRET=.*|JWT_SECRET=$(openssl rand -hex 32)|" \
      -e "s|^REVALIDATE_SECRET=.*|REVALIDATE_SECRET=$SECRET|" \
      -e "s|^ADMIN_NAME=.*|ADMIN_NAME=Administrator|" \
      -e "s|^ADMIN_EMAIL=.*|ADMIN_EMAIL=$EMAIL|" \
      -e "s|^ADMIN_PASSWORD=.*|ADMIN_PASSWORD=$ADMIN_PASS|" "$APP/backend/.env.example" > "$APP/backend/.env"
  sed -e "s|^SITE_URL=.*|SITE_URL=https://$DOMAIN|" -e "s|^REVALIDATE_SECRET=.*|REVALIDATE_SECRET=$SECRET|" "$APP/frontend/.env.example" > "$APP/frontend/.env.local"
  umask 022
  chmod 600 "$APP/backend/.env" "$APP/frontend/.env.local"
fi
if ! grep -q '^security:' /etc/mongod.conf; then
  printf 'security:\n  authorization: enabled\n' >> /etc/mongod.conf
  systemctl restart mongod
  sleep 4
fi

echo "== The shop"
bash "$APP/deploy/deploy.sh"

echo "== Nginx"
sed -e "s/BARE_DOMAIN/$BARE/g" -e "s/DOMAIN/$DOMAIN/g" "$APP/deploy/nginx-danny-jones.conf" > /etc/nginx/sites-available/danny-jones
ln -sf /etc/nginx/sites-available/danny-jones /etc/nginx/sites-enabled/danny-jones
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx

echo "== Firewall, daily backup"
ufw allow OpenSSH >/dev/null; ufw allow 'Nginx Full' >/dev/null; ufw --force enable >/dev/null
[ -f /etc/danny-jones-backup.conf ] || printf '# See deploy/backup.sh\nPUBLIC_KEY=\nS3_URL=\nKEEP_DAYS=14\n' > /etc/danny-jones-backup.conf
chmod 600 /etc/danny-jones-backup.conf
echo "15 2 * * * root bash $APP/deploy/backup.sh >> /var/log/danny-jones-backup.log 2>&1" > /etc/cron.d/danny-jones-backup

echo "== https"
certbot --nginx -d "$DOMAIN" -d "$BARE" -m "$EMAIL" --agree-tos --redirect --non-interactive \
  || certbot --nginx -d "$DOMAIN" -m "$EMAIL" --agree-tos --redirect --non-interactive \
  || echo "!! No certificate yet. Point the DNS records of $DOMAIN and $BARE to this machine, open ports 80 and 443 in the security group, then run: sudo certbot --nginx -d $DOMAIN -d $BARE"

echo
echo "Shop:  https://$DOMAIN"
echo "Admin: https://$DOMAIN/admin"
echo "Sign in with $EMAIL and the ADMIN_PASSWORD in $APP/backend/.env, then change it in the admin,"
echo "connect an authenticator app, and delete the ADMIN_PASSWORD line. Set up /etc/danny-jones-backup.conf before you open."
