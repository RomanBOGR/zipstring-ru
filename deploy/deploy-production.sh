#!/usr/bin/env bash
set -euo pipefail

TAG=${1:?usage: deploy-production.sh <candidate-tag>}
COMPOSE_FILE=${COMPOSE_FILE:-/opt/zipstring-admin-src/admin/compose.production.yml}
CONTAINER=zipstring-admin-production
CONTEXT=/opt/zipstring-admin-src
LOCK_FILE=/run/lock/infra-production-deploy.lock
DISK_PREFLIGHT=${DISK_PREFLIGHT:-/opt/infra/docker-disk-preflight.sh}
IMAGE_PREFLIGHT=${IMAGE_PREFLIGHT:-/opt/infra/docker-deploy-preflight.sh}
IMAGE="zipstring-admin:$TAG"
CONTENT_LINK=/opt/zipstring-admin/production/published/current

case "$TAG" in
  candidate-*|release-*) ;;
  *) printf 'candidate tag must start with candidate- or release-\n' >&2; exit 2 ;;
esac
command -v flock >/dev/null 2>&1 || { printf 'flock is required\n' >&2; exit 1; }
mkdir -p "$(dirname "$LOCK_FILE")"
exec 9>"$LOCK_FILE"
flock -n 9 || { printf 'another production deploy is running\n' >&2; exit 75; }
[ -r "$CONTEXT/admin/Dockerfile" ] || { printf 'zipstring build context is missing\n' >&2; exit 1; }
[ -r "$COMPOSE_FILE" ] || { printf 'production compose is missing\n' >&2; exit 1; }
[ -x "$DISK_PREFLIGHT" ] || { printf 'disk preflight is not installed\n' >&2; exit 1; }
[ -x "$IMAGE_PREFLIGHT" ] || { printf 'image preflight is not installed\n' >&2; exit 1; }

"$DISK_PREFLIGHT"
current_id=$(docker inspect -f '{{.Image}}' "$CONTAINER" 2>/dev/null || true)
[ -n "$current_id" ] || { printf 'current production image is unknown\n' >&2; exit 1; }
rollback_tag="runtime-rollback-$(date -u +%Y%m%d-%H%M%S)"
rollback_image="zipstring-admin:$rollback_tag"
docker tag "$current_id" "$rollback_image"
[ -L "$CONTENT_LINK" ] || { printf 'content link is not a symlink\n' >&2; exit 1; }
content_before_link=$(readlink "$CONTENT_LINK")
content_before=$(readlink -f "$CONTENT_LINK")

PRODUCTION_IMAGE_TAG="$TAG" docker compose -f "$COMPOSE_FILE" build --quiet production >/tmp/zipstring-admin-build-image-id
candidate_id=$(docker image inspect -f '{{.Id}}' "$IMAGE")
"$IMAGE_PREFLIGHT" "$IMAGE" 10 3

health_check() {
  for _ in $(seq 1 15); do
    if docker exec "$CONTAINER" node -e 'fetch("http://127.0.0.1:3103/admin", { signal: AbortSignal.timeout(3000) }).then(r => { if (!r.ok && r.status !== 302 && r.status !== 401) process.exit(1); }).catch(() => process.exit(1) )'; then
      return 0
    fi
    sleep 2
  done
  return 1
}
rollback() {
  printf 'runtime health failed; rolling back to %s\n' "$rollback_image" >&2
  PRODUCTION_IMAGE_TAG="$rollback_tag" docker compose -f "$COMPOSE_FILE" up -d --no-build production
  health_check
  [ "$(docker inspect -f '{{.Image}}' "$CONTAINER")" = "$current_id" ] || { printf 'rollback image mismatch\n' >&2; exit 1; }
  [ -L "$CONTENT_LINK" ] && [ "$(readlink "$CONTENT_LINK")" = "$content_before_link" ] && [ "$(readlink -f "$CONTENT_LINK")" = "$content_before" ] || { printf 'content symlink changed during rollback\n' >&2; exit 1; }
  exit 1
}

if ! PRODUCTION_IMAGE_TAG="$TAG" docker compose -f "$COMPOSE_FILE" up -d --no-build production; then
  rollback
fi
health_check || rollback
[ "$(docker inspect -f '{{.Image}}' "$CONTAINER")" = "$candidate_id" ] || rollback
[ -L "$CONTENT_LINK" ] && [ "$(readlink "$CONTENT_LINK")" = "$content_before_link" ] && [ "$(readlink -f "$CONTENT_LINK")" = "$content_before" ] || rollback
printf 'deploy healthy image=%s rollback=%s content=%s\n' "$candidate_id" "$rollback_image" "$content_before"
