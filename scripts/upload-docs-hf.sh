#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

hf upload DineVina/DineVina-artifacts "$repo_root/docs" docs \
  --repo-type dataset \
  --exclude 'ans/**' --exclude 'specs/**' --exclude '**/node_modules/**' \
  --exclude '**/.env' --exclude '**/.env.*' --exclude '**/*.key' --exclude '**/*.pem' \
  --exclude '**/credentials.json' --exclude '**/service-account*.json' \
  --exclude '**/*.db' --exclude '**/*.sqlite3' \
  --commit-message "Update DineVina documentation"
