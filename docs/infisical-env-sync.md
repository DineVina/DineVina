# Infisical `.env` Sync Guide

This repository uses **Infisical Cloud** (`https://app.infisical.com`) to sync environment variables across the team without committing `.env` files to Git.

- **Organization:** `DineVina`
- **Project:** `DineVina` (linked via committed `.infisical.yaml`)
- **Environments:** `dev`, `prod`
- **Helper script:** `./scripts/sync-env.sh`
- **Agent skill:** `.agents/skills/infisical-env-sync/SKILL.md`

---

## 1. First-time setup (teammates)

1. Accept your email invitation to the **DineVina** organization on <https://app.infisical.com>.
2. Install the [Infisical CLI](https://infisical.com/docs/cli/overview).
3. Log in with a dedicated profile name and bind **only** this repository directory (so any other Infisical profiles you use at work/other projects remain untouched):

   ```bash
   infisical login --domain https://app.infisical.com --save-as dinevina
   infisical profile bind dinevina
   ```

4. Verify your local binding:

   ```bash
   infisical profile current --silent
   ```

   You should see `Organization: DineVina`, `Domain: https://app.infisical.com`, and `Project: 6c1e13ca-14a9-4228-b86d-241e14d4c483` via `.infisical.yaml`.

---

## 2. Pulling `.env` for local development

Docker Compose (`compose.yaml`), `backend/app/supabase_sync.py`, and integration tests read `.env` at the repository root.

```bash
./scripts/sync-env.sh            # pulls 'dev' -> .env (chmod 600, backs up previous .env to .env.bak)
./scripts/sync-env.sh -e prod    # pulls 'prod' -> .env
```

Windows PowerShell (without Git Bash / WSL):

```powershell
infisical secrets-manager secrets export --env dev --format dotenv --output-file .env
```

To verify that your `.env` contains every key documented in `.env.example` (without printing any values):

```bash
./scripts/sync-env.sh --check
```

---

## 3. Running commands without writing `.env` (`infisical run`)

If you prefer injecting environment variables into a single command in memory:

```bash
infisical run --env=dev -- PYTHONPATH=backend .venv/bin/uvicorn app.main:app --reload --port 8000
infisical run --env=dev -- PYTHONPATH=backend .venv/bin/pytest backend/tests -q
```

---

## 4. Pushing updated secrets to Infisical

When you add or update a variable in your local `.env`:

1. If it is a new key name, add a safe placeholder entry to `.env.example` so teammates and `--check` know it exists.
2. Push non-empty `KEY=VALUE` entries to the target environment:

   ```bash
   ./scripts/sync-env.sh --push -e dev
   # If prod should also receive the updated value:
   ./scripts/sync-env.sh --push -e prod
   ```

> **Note:** Empty keys (such as optional `KEY=` placeholders) are skipped by `--push`. Never push local-only overrides to `prod` unintentionally.

---

## 5. Using AI coding agents with Infisical

### Cross-agent skill

A project skill is committed at `.agents/skills/infisical-env-sync/SKILL.md`. Agents that support the `.agents/skills` standard (Devin CLI, Codex, Copilot, etc.) can follow it to check your profile, pull/validate `.env`, or push changes safely without printing secret values.

### Optional: Infisical MCP server

If you connect an MCP client (Claude Code, VS Code, Codex) to Infisical:

- **MCP URL:** `https://app.infisical.com/api/mcp`
- When authorizing in the browser, verify the **DineVina** organization is selected.
- Choose **Describe Only** (key names & metadata only) or **Read Only** unless the agent explicitly needs to create/update secrets.
- Remember that any secret value read via **Read Only** or **Full Access** is sent to the MCP client and its model context.

---

## 6. Security checklist

- Never commit `.env`, `.env.*` (except `.env.example`), or `.env.bak`.
- Never paste secret values into Git commit messages, PR descriptions, issues, or chat logs.
- Use `infisical profile bind dinevina` instead of overwriting your global default profile if you work across multiple organizations.
