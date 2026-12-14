#!/usr/bin/env bash
set -euo pipefail
ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)
FEATURE_DIR="$ROOT/.specify"
TASKS_TEMPLATE="$FEATURE_DIR/templates/tasks-template.md"
TASKS_TEMPLATE_CONTENT='### Tasks\n\n<!-- Generated task checklist. -->'
BRANCH=$(git -C "$ROOT" branch --show-current)
for file in "$FEATURE_DIR/spec.md" "$FEATURE_DIR/plan.md" "$FEATURE_DIR/research.md" "$FEATURE_DIR/data-model.md" "$FEATURE_DIR/contracts/admin-ui.md" "$FEATURE_DIR/quickstart.md"; do
  [[ -f "$file" ]] || { printf 'Missing required artifact: %s\n' "$file" >&2; exit 1; }
done
if [[ ! -f "$TASKS_TEMPLATE" ]]; then
  mkdir -p "$(dirname "$TASKS_TEMPLATE")"
  printf '%s\n' "$TASKS_TEMPLATE_CONTENT" > "$TASKS_TEMPLATE"
fi
python3 - "$FEATURE_DIR" "$TASKS_TEMPLATE_CONTENT" "$TASKS_TEMPLATE" <<'PY'
import json, sys
feature_dir, content, template = sys.argv[1:]
print(json.dumps({
  'FEATURE_DIR': feature_dir,
  'TASKS_TEMPLATE_CONTENT': content,
  'TASKS_TEMPLATE': template,
  'AVAILABLE_DOCS': ['spec.md', 'plan.md', 'research.md', 'data-model.md', 'contracts/admin-ui.md', 'quickstart.md', 'memory/constitution.md'],
}, ensure_ascii=False))
PY
