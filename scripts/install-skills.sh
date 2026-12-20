#!/usr/bin/env sh
set -eu

if command -v bunx >/dev/null 2>&1; then
  RUNNER="bunx"
elif command -v npx >/dev/null 2>&1; then
  RUNNER="npx"
else
  echo "[skills] Neither bunx nor npx is installed." >&2
  exit 1
fi

SKILLS="
nextlevelbuilder/ui-ux-pro-max-skill@ui-ux-pro-max
pbakaus/impeccable@impeccable
affaan-m/ecc@frontend-patterns
vercel-labs/agent-skills@web-design-guidelines
vercel-labs/agent-skills@vercel-react-best-practices
"

for pkg in $SKILLS; do
  echo "Installing $pkg via $RUNNER..."
  "$RUNNER" skills add "$pkg" -g -y
done
