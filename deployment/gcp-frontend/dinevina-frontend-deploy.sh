#!/usr/bin/env bash
set -euo pipefail

app="${1:-}"
case "$app" in
  web|partner|admin) ;;
  *)
    echo "Invalid app name: $app" >&2
    exit 1
    ;;
esac

target="/var/www/dinevina-$app"
staging="${target}.new"
backup="${target}.prev"

rm -rf "$staging"
mkdir -p "$staging"
tar -xf - -C "$staging"
chmod -R a+rX "$staging"
rm -rf "$backup"
if [ -d "$target" ]; then
  mv "$target" "$backup"
fi
mv "$staging" "$target"
