#!/usr/bin/env sh
set -eu

REPO_ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
CHECKER="$REPO_ROOT/scripts/hooks/check-frontend-file.mjs"

if [ ! -f "$CHECKER" ]; then
  exit 0
fi

if command -v bun >/dev/null 2>&1; then
  exec bun "$CHECKER" --staged
elif command -v node >/dev/null 2>&1; then
  exec node "$CHECKER" --staged
else
  echo "[frontend-hook] Neither bun nor node is installed; skipping frontend check." >&2
  exit 0
fi
