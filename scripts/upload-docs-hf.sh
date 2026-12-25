#!/usr/bin/env bash
# Upload course artifacts to Hugging Face. Engineering docs (docs/adr,
# docs/test-cases, docs/*.md) stay on GitHub only; see docs/README.md.
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

hf upload DineVina/DineVina-artifacts "$repo_root/docs" docs \
  --repo-type dataset \
  --include 'PAs/**' --include 'weekly-reports/**' --include 'meeting-minutes/**' \
  --include 'ai-usage/**' --include 'git-commit-log/**' \
  --exclude 'ans/**' --exclude 'specs/**' --exclude '**/node_modules/**' \
  --exclude '**/.env' --exclude '**/.env.*' --exclude '**/*.key' --exclude '**/*.pem' \
  --exclude '**/credentials.json' --exclude '**/service-account*.json' \
  --exclude '**/*.db' --exclude '**/*.sqlite3' \
  --commit-message "Update DineVina course artifacts"
