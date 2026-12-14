---
name: infisical-env-sync
description: "Pull, validate, and push team .env secrets using Infisical CLI for DineVina. Use when setting up local env vars, syncing .env before Docker/backend/tests, checking missing keys, or updating shared dev/prod secrets in Infisical."
triggers:
  - user
  - model
---

# Infisical `.env` Sync

Manage environment variables for DineVina using Infisical Cloud (`https://app.infisical.com`, organization `DineVina`, linked via `.infisical.yaml`).

## Non-Negotiable Security Rules

1. **Never display secret values.** Do not read `.env` or `.env.bak` into output, do not echo env values, and do not pass `--show-values` to `infisical` commands. Inspect only key names (for example via `./scripts/sync-env.sh --check`).
2. **Never commit secrets.** Keep `.env`, `.env.*` (except `.env.example`), and `.env.bak` untracked.
3. **Never alter other Infisical profiles.** Do not run `infisical profile use` globally when the user has another org/workspace; use `infisical profile bind dinevina` (repo-local) or `--profile dinevina`.
4. **Confirm before remote writes.** Before running `--push` (especially to `prod`) or `--force`, confirm the target environment (`dev` or `prod`) with the user.

## Step 1: Verify CLI & Profile Binding

Check that `infisical` is installed and bound to the `DineVina` org on `https://app.infisical.com`:

```bash
command -v infisical
infisical profile current --silent
```

Confirm output shows:
- **Domain:** `https://app.infisical.com`
- **Organization:** `DineVina`
- **Project:** `6c1e13ca-14a9-4228-b86d-241e14d4c483` (loaded automatically from `.infisical.yaml`)

If missing or expired, have the user authenticate in their browser and bind only this directory:

```bash
infisical login --domain https://app.infisical.com --save-as dinevina
infisical profile bind dinevina
```

## Step 2: Pull `.env` or Inject in Memory

### Pull `.env` (for Docker Compose, `load_dotenv`, and F3/F5 tests)

```bash
./scripts/sync-env.sh            # pulls dev -> .env (chmod 600, backs up previous .env)
./scripts/sync-env.sh -e prod    # pulls prod -> .env
```

Windows PowerShell fallback (without Bash/WSL):

```powershell
infisical secrets-manager secrets export --env dev --format dotenv --output-file .env
```

### Inject in memory without writing `.env`

```bash
infisical run --env=dev -- PYTHONPATH=backend .venv/bin/uvicorn app.main:app --reload
infisical run --env=dev -- PYTHONPATH=backend .venv/bin/pytest backend/tests -q
```

## Step 3: Validate Keys (No Values Printed)

Compare local `.env` against `.env.example`:

```bash
./scripts/sync-env.sh --check
```

List remote secret key names only:

```bash
infisical secrets-manager secrets get --env dev -o json --silent \
  | python3 -c "import json,sys; print('\n'.join(sorted(s['secretKey'] for s in json.load(sys.stdin))))"
```

## Step 4: Push Local `.env` Updates to Infisical

After confirming with the user which environment (`dev` or `prod`) to update:

1. Ensure `.env.example` documents any newly added key names (with placeholder values only).
2. Run push from the repo root:

```bash
./scripts/sync-env.sh --push -e dev
# or, when explicitly updating prod:
./scripts/sync-env.sh --push -e prod
```

`scripts/sync-env.sh --push` uploads only non-empty `KEY=VALUE` lines and suppresses secret values from terminal output.

See `docs/infisical-env-sync.md` for full onboarding, MCP client setup (`https://app.infisical.com/api/mcp`), and troubleshooting.
