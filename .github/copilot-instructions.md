# DineVina Copilot Instructions

Follow `AGENTS.md` for all backend, frontend, and PR rules:
- Prefer `bun` (`bun install`, `bun run dev/build/test:e2e`, `bunx`) when available, falling back to `npm`/`npx` (or run `./scripts/frontend.sh <cmd>`).
- Keep `frontend/package-lock.json` in sync via `bun run sync:lock` after changing dependencies; do not commit `bun.lock`.
- Keep `.js/.jsx/.ts/.tsx/.html` files `<= 20 KB` and compliant with UI/UX, accessibility, and security rules checked by `./scripts/frontend.sh check:files`.
