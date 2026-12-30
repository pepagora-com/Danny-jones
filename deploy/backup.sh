#!/usr/bin/env bash
# Database and uploaded pictures. Runs every night as root (see /etc/cron.d/danny-jones-backup).
# Set in /etc/danny-jones-backup.conf:
#   PUBLIC_KEY=/etc/danny-jones-backup.pub   encrypt with this public GPG key; keep the private key OFF this machine
#   S3_URL=s3://your-bucket/danny-jones      copy there; the role of the machine should only be allowed to add files
#   KEEP_DAYS=14                             how long copies stay on this machine
set -euo pipefail
umask 077
OUT="${OUT:-/var/backups/danny-jones}"
CONF_FILE="${CONF_FILE:-/etc/danny-jones-backup.conf}"
PUBLIC_KEY=""; S3_URL=""; KEEP_DAYS=14
# shellcheck disable=SC1090
[ -f "$CONF_FILE" ] && . "$CONF_FILE"
STAMP="$(date +%F-%H%M)"
WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT
# The address holds the password: hand it over in a file, not on the command line
printf 'uri: "%s"\n' "$(grep '^MONGO_URL=' "$(dirname "$0")/../backend/.env" | cut -d= -f2-)" > "$WORK/conf"

END=""; [ -n "$PUBLIC_KEY" ] && END=".gpg"
keep() { if [ -n "$PUBLIC_KEY" ]; then gpg --homedir "$WORK" --batch --quiet --trust-model always --recipient-file "$PUBLIC_KEY" --encrypt; else cat; fi; }
mkdir -p "$OUT"
DB="$OUT/db-$STAMP.gz$END"; PICTURES="$OUT/uploads-$STAMP.tar.gz$END"
mongodump --config="$WORK/conf" --archive --gzip --quiet | keep > "$DB"
tar -cz -C "${DATA:-/var/www/danny-jones}" uploads | keep > "$PICTURES"
[ -s "$DB" ] && [ -s "$PICTURES" ] || { echo "$STAMP FAILED: empty file"; exit 1; }

if [ -n "$S3_URL" ]; then for f in "$DB" "$PICTURES"; do aws s3 cp --only-show-errors "$f" "$S3_URL/"; done; fi
find "$OUT" -type f -mtime "+$KEEP_DAYS" -delete
echo "$STAMP done${S3_URL:+, copied to $S3_URL}"
[ -n "$PUBLIC_KEY" ] || echo "  note: not encrypted, set PUBLIC_KEY in $CONF_FILE"
[ -n "$S3_URL" ] || echo "  note: only on this machine, set S3_URL in $CONF_FILE"
# To bring it back, on a machine with the private key:
#   gpg --decrypt db-....gz.gpg | mongorestore --uri="..." --archive --gzip --drop
