#!/usr/bin/env bash
set -euo pipefail
ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)
FEATURE_DIR="$ROOT/.specify"
[[ -f "$FEATURE_DIR/tasks.md" ]] || { echo 'Missing tasks.md' >&2; exit 1; }
python3 - "$FEATURE_DIR" <<'PY'
import json, pathlib, sys
feature = pathlib.Path(sys.argv[1])
print(json.dumps({
  'FEATURE_DIR': str(feature),
  'AVAILABLE_DOCS': [str(p.relative_to(feature)) for p in sorted(feature.rglob('*')) if p.is_file() and p.name != 'tasks.md'],
}, ensure_ascii=False))
PY
