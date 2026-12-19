#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
REPO_ROOT="$(CDPATH= cd -- "$SCRIPT_DIR/../.." && pwd)"
cd "$REPO_ROOT"

PREV_SHA="${VERCEL_GIT_PREVIOUS_SHA:-}"
STAGE_DIR=""
DRY_RUN=0
FORCE_ALL=0

while [ "$#" -gt 0 ]; do
  case "$1" in
    --prev-sha)
      PREV_SHA="${2:-}"
      shift 2
      ;;
    --stage-dir)
      STAGE_DIR="${2:-}"
      shift 2
      ;;
    --dry-run)
      DRY_RUN=1
      shift
      ;;
    --all)
      FORCE_ALL=1
      shift
      ;;
    *)
      echo "Usage: $0 [--prev-sha <sha>] [--stage-dir <dir>] [--dry-run] [--all]" >&2
      exit 1
      ;;
  esac
done

export VERCEL_GIT_PREVIOUS_SHA="$PREV_SHA"

read_ignore_command() {
  local app_dir="$1"
  python3 - "$app_dir/vercel.json" <<'PY'
import json, sys
from pathlib import Path
cfg = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
print(cfg.get("ignoreCommand", ""))
PY
}

build_app() {
  local app="$1"
  if command -v bun >/dev/null 2>&1; then
    bun run --filter "@dinevina/$app" build
  else
    npm --workspace="@dinevina/$app" run build
  fi
}

BUILT_APPS=""
SKIPPED_APPS=""

for app in web partner admin; do
  app_dir="$REPO_ROOT/apps/$app"
  ignore_cmd="$(read_ignore_command "$app_dir")"

  should_build=1
  if [ "$FORCE_ALL" -eq 0 ] && [ -n "$ignore_cmd" ]; then
    if (cd "$app_dir" && sh -c "$ignore_cmd"); then
      should_build=0
    fi
  fi

  if [ "$should_build" -eq 0 ]; then
    echo "[gcp-build] Skipping apps/$app (no changes in apps/$app or packages/shared since ${PREV_SHA:-N/A})"
    SKIPPED_APPS="${SKIPPED_APPS:+$SKIPPED_APPS }$app"
    continue
  fi

  echo "[gcp-build] Building apps/$app (Root Directory: apps/$app)"
  if [ "$DRY_RUN" -eq 0 ]; then
    build_app "$app"
    if [ -n "$STAGE_DIR" ]; then
      target="$STAGE_DIR/dinevina-$app"
      rm -rf "$target"
      mkdir -p "$target"
      cp -R "$app_dir/dist/." "$target/"
    fi
  fi
  BUILT_APPS="${BUILT_APPS:+$BUILT_APPS }$app"
done

echo "[gcp-build] Built: ${BUILT_APPS:-none}"
echo "[gcp-build] Skipped: ${SKIPPED_APPS:-none}"
if [ -n "${GITHUB_OUTPUT:-}" ]; then
  echo "built_apps=$BUILT_APPS" >> "$GITHUB_OUTPUT"
  echo "skipped_apps=$SKIPPED_APPS" >> "$GITHUB_OUTPUT"
fi
