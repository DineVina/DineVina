#!/usr/bin/env sh
set -eu

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
CHECKER="$SCRIPT_DIR/check-frontend-file.mjs"

if command -v bun >/dev/null 2>&1; then
  exec bun "$CHECKER" "$@"
elif command -v node >/dev/null 2>&1; then
  exec node "$CHECKER" "$@"
else
  exit 0
fi
