---
trigger: always_on
---

# DineVina Frontend Rules

Follow `AGENTS.md` and `.agents/skills/dinevina-frontend-standards/SKILL.md`:

- Prefer `bun` (`bun install`, `bun run dev/build/test:e2e`, `bunx`) when available; fall back to `npm`/`npx` if `bun` is not installed, or use `./scripts/frontend.sh <cmd>`.
- Keep `frontend/package-lock.json` in sync (`bun run sync:lock`) whenever `frontend/package.json` changes. Do not commit `bun.lock`.
- Enforce `<= 20 KB` max size, security (no `dangerouslySetInnerHTML`/`eval`), HTML metadata, and React accessibility rules on `.js/.jsx/.ts/.tsx/.html` files (`./scripts/frontend.sh check:files`).
