#!/usr/bin/env sh
set -eu

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
REPO_ROOT="$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd)"
FRONTEND_DIR="$REPO_ROOT/frontend"

if [ "$#" -eq 0 ]; then
  echo "Usage: $0 <install|add|remove|dev|build|test:e2e|test:f5|sync:lock|exec ...>" >&2
  exit 1
fi

CMD="$1"
shift

sync_npm_lock() {
  if command -v npm >/dev/null 2>&1; then
    (cd "$FRONTEND_DIR" && npm install --package-lock-only --ignore-scripts)
  else
    echo "[frontend] Warning: npm not found, frontend/package-lock.json was not synced." >&2
  fi
}

if command -v bun >/dev/null 2>&1; then
  case "$CMD" in
    install|ci)
      (cd "$FRONTEND_DIR" && bun install "$@")
      ;;
    add|remove|update)
      (cd "$FRONTEND_DIR" && bun "$CMD" "$@")
      sync_npm_lock
      ;;
    sync:lock)
      sync_npm_lock
      ;;
    exec)
      (cd "$FRONTEND_DIR" && bunx "$@")
      ;;
    *)
      (cd "$FRONTEND_DIR" && bun run "$CMD" "$@")
      ;;
  esac
elif command -v npm >/dev/null 2>&1; then
  case "$CMD" in
    install|ci)
      if [ "$#" -eq 0 ]; then
        (cd "$FRONTEND_DIR" && npm ci)
      else
        (cd "$FRONTEND_DIR" && npm install "$@")
      fi
      ;;
    add)
      (cd "$FRONTEND_DIR" && npm install "$@")
      ;;
    remove)
      (cd "$FRONTEND_DIR" && npm uninstall "$@")
      ;;
    update)
      (cd "$FRONTEND_DIR" && npm update "$@")
      ;;
    sync:lock)
      sync_npm_lock
      ;;
    exec)
      (cd "$FRONTEND_DIR" && npx "$@")
      ;;
    *)
      (cd "$FRONTEND_DIR" && npm run "$CMD" "$@")
      ;;
  esac
else
  echo "[frontend] Neither bun nor npm is installed." >&2
  exit 1
fi
