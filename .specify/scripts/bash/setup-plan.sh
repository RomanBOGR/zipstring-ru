#!/usr/bin/env bash
set -euo pipefail

ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)
BRANCH=$(git -C "$ROOT" branch --show-current)
FEATURE_DIR="$ROOT/.specify"
FEATURE_SPEC="$FEATURE_DIR/spec.md"
IMPL_PLAN="$FEATURE_DIR/plan.md"

for file in "$FEATURE_SPEC" "$IMPL_PLAN" "$FEATURE_DIR/memory/constitution.md"; do
  if [[ ! -f "$file" ]]; then
    printf 'Missing required artifact: %s\n' "$file" >&2
    exit 1
  fi
done

python3 - "$FEATURE_SPEC" "$IMPL_PLAN" "$FEATURE_DIR" "$BRANCH" <<'PY'
import json
import sys
spec, plan, feature_dir, branch = sys.argv[1:]
print(json.dumps({
    "FEATURE_SPEC": spec,
    "IMPL_PLAN": plan,
    "FEATURE_DIR": feature_dir,
    "BRANCH": branch,
}, ensure_ascii=False))
PY
