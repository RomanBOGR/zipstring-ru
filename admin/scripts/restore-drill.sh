#!/usr/bin/env bash
set -euo pipefail

ROOT="${ZIPSTRING_ADMIN_ROOT:-/opt/zipstring-admin}"
S3_ENV="${S3_ENV_FILE:-/opt/payment-requests/.env.production}"
RESTORE="$(mktemp -d /tmp/zipstring-admin-restore.XXXXXX)"
current_env=unknown
current_kind=unknown
trap 'rc=$?; if [ "$rc" -ne 0 ]; then printf "restore drill failed: %s/%s\\n" "$current_env" "$current_kind" >&2; fi; rm -rf "$RESTORE"; exit "$rc"' EXIT

command -v rclone >/dev/null
[ -r "$S3_ENV" ]
eval "$(grep -E '^S3_(ENDPOINT|REGION|ACCESS_KEY_ID|SECRET_ACCESS_KEY|BUCKET)=' "$S3_ENV")"
export RCLONE_CONFIG_TWCS_TYPE=s3
export RCLONE_CONFIG_TWCS_PROVIDER=Other
export RCLONE_CONFIG_TWCS_ACCESS_KEY_ID="${S3_ACCESS_KEY_ID:-}"
export RCLONE_CONFIG_TWCS_SECRET_ACCESS_KEY="${S3_SECRET_ACCESS_KEY:-}"
export RCLONE_CONFIG_TWCS_ENDPOINT="${S3_ENDPOINT:-}"
export RCLONE_CONFIG_TWCS_REGION="${S3_REGION:-}"

for env in staging production; do
  current_env="$env"
  for kind in data published; do
    current_kind="$kind"
    printf "restoring %s/%s\\n" "$env" "$kind"
    mkdir -p "$RESTORE/$env/$kind"
    rclone copy "twcs:${S3_BUCKET}/zipstring-admin/$env/$kind" "$RESTORE/$env/$kind" --transfers 2 --checkers 2
    printf "restored %s/%s\\n" "$env" "$kind"
  done
  current_kind=data
  test -s "$RESTORE/$env/data/draft.json"
  test -s "$RESTORE/$env/data/users.json"
  if [ -f "$RESTORE/$env/data/media-index.json" ]; then test -s "$RESTORE/$env/data/media-index.json"; fi
  test -s "$RESTORE/$env/published/current/index.html"
  test -s "$RESTORE/$env/published/current/original/index.html"
  test -s "$RESTORE/$env/published/current/aracna/index.html"
done

printf 'ZipString admin restore drill passed: restored staging and production data/releases\n'
