---
trigger: always_on
---

Follow `AGENTS.md` and `.agents/skills/dinevina-frontend-standards/SKILL.md`:
- Prefer `bun` (`./scripts/frontend.sh`) and fall back to `npm`. Sync `frontend/package-lock.json` via `bun run sync:lock` after dependency changes.
- Keep `.js/.jsx/.ts/.tsx/.html` files `<= 20 KB`, accessible (`<img alt>`, semantic `<button type=...>`, visible focus), and free of `dangerouslySetInnerHTML`/`eval`/`@ts-ignore`.
