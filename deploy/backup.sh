#!/usr/bin/env bash
# Database and uploaded pictures, kept for 14 days. Runs every night (see /etc/cron.d).
# Copy the folder off the machine as well, for example:  aws s3 sync /var/backups/danny-jones s3://your-bucket/
set -euo pipefail
OUT=/var/backups/danny-jones
STAMP="$(date +%F-%H%M)"
URL="$(grep '^MONGO_URL=' "$(dirname "$0")/../backend/.env" | cut -d= -f2-)"
# The address holds the password: hand it over in a file, not on the command line
CONF="$(mktemp)"; trap 'rm -f "$CONF"' EXIT
printf 'uri: "%s"\n' "$URL" > "$CONF"
mongodump --config="$CONF" --archive="$OUT/db-$STAMP.gz" --gzip --quiet
tar -czf "$OUT/uploads-$STAMP.tar.gz" -C /var/www/danny-jones uploads
find "$OUT" -type f -mtime +14 -delete
echo "$STAMP done"
# To bring it back:  mongorestore --uri="..." --archive=db-....gz --gzip --drop
