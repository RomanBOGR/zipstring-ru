#!/usr/bin/env bash
set -euo pipefail

ROOT="${ZIPSTRING_ADMIN_ROOT:-/opt/zipstring-admin}"
S3_ENV="${S3_ENV_FILE:-/opt/payment-requests/.env.production}"
STAMP="$(date +%Y%m%d-%H%M%S)"

if ! command -v rclone >/dev/null 2>&1; then
  echo "rclone is required" >&2
  exit 1
fi
if [ ! -r "$S3_ENV" ]; then
  echo "S3 environment file is missing" >&2
  exit 1
fi

eval "$(grep -E '^S3_(ENDPOINT|REGION|ACCESS_KEY_ID|SECRET_ACCESS_KEY|BUCKET)=' "$S3_ENV")"
export RCLONE_CONFIG_TWCS_TYPE=s3
export RCLONE_CONFIG_TWCS_PROVIDER=Other
export RCLONE_CONFIG_TWCS_ACCESS_KEY_ID="${S3_ACCESS_KEY_ID:-}"
export RCLONE_CONFIG_TWCS_SECRET_ACCESS_KEY="${S3_SECRET_ACCESS_KEY:-}"
export RCLONE_CONFIG_TWCS_ENDPOINT="${S3_ENDPOINT:-}"
export RCLONE_CONFIG_TWCS_REGION="${S3_REGION:-}"

for env in staging production; do
  for kind in data published; do
    source="$ROOT/$env/$kind"
    [ -d "$source" ] || { echo "Missing $source" >&2; exit 1; }
    rclone sync "$source" "twcs:${S3_BUCKET}/zipstring-admin/$env/$kind" --copy-links --transfers 2 --checkers 2 --exclude '/bitrix-directory.json' --exclude '/.bitrix-directory.json-*'
  done
done

printf 'ok\n%s\n' "$(date +%s)" > "$ROOT/staging/offsite-backup.ok"
printf 'ok\n%s\n' "$(date +%s)" > "$ROOT/production/offsite-backup.ok"
printf 'zipstring-admin backup %s\n' "$STAMP" > "$ROOT/backup-last-success.txt"
chmod 600 "$ROOT"/*/offsite-backup.ok
printf 'ZipString admin offsite backup completed\n'
