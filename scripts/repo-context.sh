#!/usr/bin/env bash
# Prints a compact project map. Cheaper than letting an AI scan the repo.
#   bash scripts/repo-context.sh [--files]
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
SKIP='node_modules|\.git$|dist|__pycache__|\.venv|evidence'

echo "# Repo map: $(basename "$ROOT")"
echo
echo "## Top level"
find . -maxdepth 1 -mindepth 1 -not -name '.git' -not -name 'node_modules' -not -name 'evidence' \
  -not -name 'dist' -not -name '__pycache__' -not -name '.venv' | sed 's|^\./||' | sort

if [ "${1:-}" = "--files" ]; then
  echo
  echo "## Source files (lines)"
  find backend/store frontend/src -type f \( -name '*.py' -o -name '*.js' -o -name '*.jsx' -o -name '*.css' \) \
    | grep -Ev "$SKIP" | while read -r f; do printf '%5s  %s\n' "$(wc -l < "$f")" "${f#./}"; done
fi

echo
echo "## Verify"
echo "backend tests : backend/.venv/Scripts/python.exe manage.py test store"
echo "frontend tests: cd frontend && npm test"
echo "build         : cd frontend && npm run build"
