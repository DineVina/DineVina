#!/usr/bin/env sh
set -eu

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
REPO_ROOT="$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd)"

if [ "$#" -eq 0 ]; then
  echo "Usage: $0 <install|add|remove|dev|dev:web|dev:partner|dev:admin|build|build:web|build:partner|build:admin|test:e2e|test:f5|check:files|sync:lock|exec ...>" >&2
  exit 1
fi

CMD="$1"
shift

sync_npm_lock() {
  if command -v npm >/dev/null 2>&1; then
    if [ -d "$REPO_ROOT/node_modules/.bun" ]; then
      tmp_lock_dir="$(mktemp -d)"
      cp "$REPO_ROOT/package.json" "$tmp_lock_dir/"
      for pkg in "$REPO_ROOT"/apps/*/package.json "$REPO_ROOT"/packages/*/package.json; do
        [ -f "$pkg" ] || continue
        rel="${pkg#$REPO_ROOT/}"
        mkdir -p "$tmp_lock_dir/$(dirname "$rel")"
        cp "$pkg" "$tmp_lock_dir/$rel"
      done
      (cd "$tmp_lock_dir" && npm install --package-lock-only --ignore-scripts >/dev/null)
      cp "$tmp_lock_dir/package-lock.json" "$REPO_ROOT/package-lock.json"
      rm -rf "$tmp_lock_dir"
    else
      (cd "$REPO_ROOT" && npm install --package-lock-only --ignore-scripts)
    fi
  else
    echo "[frontend] Warning: npm not found, package-lock.json was not synced." >&2
  fi
}

if command -v bun >/dev/null 2>&1; then
  case "$CMD" in
    install|ci)
      (cd "$REPO_ROOT" && bun install "$@")
      ;;
    add|remove|update)
      (cd "$REPO_ROOT" && bun "$CMD" "$@")
      sync_npm_lock
      ;;
    sync:lock)
      sync_npm_lock
      ;;
    exec)
      (cd "$REPO_ROOT" && bunx "$@")
      ;;
    dev)
      (cd "$REPO_ROOT" && bun run dev:web "$@")
      ;;
    *)
      (cd "$REPO_ROOT" && bun run "$CMD" "$@")
      ;;
  esac
elif command -v npm >/dev/null 2>&1; then
  case "$CMD" in
    install|ci)
      if [ "$#" -eq 0 ]; then
        (cd "$REPO_ROOT" && npm ci)
      else
        (cd "$REPO_ROOT" && npm install "$@")
      fi
      ;;
    add)
      (cd "$REPO_ROOT" && npm install "$@")
      ;;
    remove)
      (cd "$REPO_ROOT" && npm uninstall "$@")
      ;;
    update)
      (cd "$REPO_ROOT" && npm update "$@")
      ;;
    sync:lock)
      sync_npm_lock
      ;;
    exec)
      (cd "$REPO_ROOT" && npx "$@")
      ;;
    dev)
      (cd "$REPO_ROOT" && npm run dev:web "$@")
      ;;
    *)
      (cd "$REPO_ROOT" && npm run "$CMD" "$@")
      ;;
  esac
else
  echo "[frontend] Neither bun nor npm is installed." >&2
  exit 1
fi
