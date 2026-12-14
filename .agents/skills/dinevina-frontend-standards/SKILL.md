---
name: dinevina-frontend-standards
description: "DineVina frontend workflow and UI/UX quality standards. Use whenever installing packages, running frontend scripts, or writing/editing .js, .jsx, .ts, .tsx, or .html files."
---

# DineVina Frontend Standards

## Package Manager (Bun first, npm fallback)

- Always prefer `bun` / `bunx` if installed (`command -v bun >/dev/null 2>&1`), otherwise fall back to `npm` / `npx`.
- Use `./scripts/frontend.sh <install|add|remove|dev|build|test:e2e|check:files|sync:lock>` from the repo root for automatic `bun -> npm` fallback.
- Keep `frontend/package-lock.json` as the shared lockfile; never commit `bun.lock`. After `bun add` or `bun remove`, run `bun run sync:lock` (or `npm install --package-lock-only --ignore-scripts`).

## File Size, UI/UX, Accessibility & Security Rules

All `.js`, `.jsx`, `.mjs`, `.cjs`, `.ts`, `.tsx`, and `.html` files are validated by `scripts/hooks/check-frontend-file.mjs`:

1. **Max 20 KB (20,480 bytes) per file:** Split large pages/modals into focused components and hooks. Legacy oversized files (`App.tsx`, `PartnerReservations.tsx`) may only be edited to shrink them.
2. **Security:** No `dangerouslySetInnerHTML`, `eval()`, `new Function()`, `document.write()`, `@ts-ignore`, or `@ts-nocheck`.
3. **HTML:** Include `<html lang="...">`, `<meta name="viewport" ...>`, and `<title>`.
4. **Accessibility & UI/UX:**
   - Every `<img>` must have `alt` (`alt=""` if decorative).
   - No positive `tabIndex` (`> 0`) and no inline `outline: none/0`.
   - Use `<button type="button|submit">` for clickable actions; never attach `onClick` to `<div>`/`<span>` without `role`, `tabIndex`, and keyboard handlers.
   - Keep components under ~350 lines and remove `console.log()` before committing.

## Recommended UI/UX Skills

If your agent environment does not yet have the global UI/UX skills installed, run `./scripts/install-skills.sh` (installs `ui-ux-pro-max`, `impeccable`, `frontend-patterns`, `web-design-guidelines`, `vercel-react-best-practices`).
