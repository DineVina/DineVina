#!/usr/bin/env sh
set -eu

REPO_ROOT="$(git rev-parse --show-toplevel)"
COMMON_GIT_DIR="$(git rev-parse --git-common-dir)"
case "$COMMON_GIT_DIR" in
  /*) ;;
  *) COMMON_GIT_DIR="$REPO_ROOT/$COMMON_GIT_DIR" ;;
esac

HOOKS_DIR="$COMMON_GIT_DIR/hooks"
mkdir -p "$HOOKS_DIR"

TARGET="$HOOKS_DIR/pre-commit"
chmod +x "$REPO_ROOT/scripts/hooks/pre-commit.sh" "$REPO_ROOT/scripts/hooks/check-frontend-file.mjs" "$REPO_ROOT/scripts/frontend.sh"

cat > "$TARGET" <<'EOF'
#!/usr/bin/env sh
REPO_ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
HOOK_SCRIPT="$REPO_ROOT/scripts/hooks/pre-commit.sh"
if [ -x "$HOOK_SCRIPT" ]; then
  exec "$HOOK_SCRIPT"
elif [ -f "$HOOK_SCRIPT" ]; then
  exec sh "$HOOK_SCRIPT"
fi
exit 0
EOF

chmod +x "$TARGET"
echo "Installed pre-commit hook at: $TARGET"
