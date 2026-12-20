# ADR 0003: Monorepo role-separated portals on GCP subdomains and cross-origin backend auth

> Domain update: the current customer portal is [dinevina.duckdns.org](https://dinevina.duckdns.org/). References to the former domain below preserve the original decision and deployment history.

Status: Proposed

## Context

Previously, DineVina served Customer, Partner, and Admin UI flows inside a single Vite SPA (`frontend/`) with a client-side role switcher in `AccountModal`, deployed to Vercel (`dinevina-web.vercel.app`) with a single GCP Nginx fallback domain (`dinevina-demo.duckdns.org`). Meanwhile, the FastAPI backend configured `CORSMiddleware` with `allow_origins=["*"]` and trusted client-supplied `X-User-Id`, `X-User-Role`, and `X-Partner-Venues` headers.

That single-origin prototype prevented origin-level isolation between roles, bundled Partner and Admin screens into Customer downloads, and lacked server-verified session tokens or portal-origin checks. The team decided to host all three role portals directly on the GCP VM under separate DuckDNS domains (`dinevina-demo.duckdns.org`, `dinevina-partner.duckdns.org`, `dinevina-admin.duckdns.org`) using a workspace monorepo while avoiding unnecessary rebuilds when only one app changes.

## Decision

1. **Monorepo workspace split (`apps/*` + `packages/shared`):**
   - Split the monolithic `frontend/` into `apps/web` (Customer), `apps/partner` (Partner F5 + F7), `apps/admin` (Admin audit/support), and `packages/shared` (types, API clients, `ReservationDialog`, `SiteChrome`, shared styles).
   - Keep `vercel.json` inside each app root (`apps/web`, `apps/partner`, `apps/admin`) with an `ignoreCommand` checking `. ../../packages/shared`. The GCP build pipeline (`scripts/gcp/build-changed-apps.sh` and `.github/workflows/deploy-gcp-frontend.yml`) executes each app's `ignoreCommand` from its Root Directory so changing one app rebuilds only that app, while changes to `packages/shared` rebuild all three apps.

2. **Dedicated GCP Nginx domains:**
   - Serve built static bundles directly from GCP Nginx (`deployment/gcp-frontend/nginx-sites.conf`):
     - `dinevina-demo.duckdns.org` → `/var/www/dinevina-web`
     - `dinevina-partner.duckdns.org` → `/var/www/dinevina-partner`
     - `dinevina-admin.duckdns.org` → `/var/www/dinevina-admin`
   - Enforce route-level API filtering at Nginx (e.g., blocking `/api/partner/` and `/api/admin/` on the Customer domain, blocking `/api/admin/` and `/api/reservations` on the Partner domain, and blocking `/api/reservations` on the Admin domain).

3. **Backend cross-origin security and signed session authentication:**
   - Replace wildcard CORS (`*`) with an explicit allowlist (`CORS_ALLOW_ORIGINS`) covering the three DuckDNS HTTPS origins and local Vite ports (`5173`, `5174`, `5175`), retaining `allow_credentials=True`.
   - Enforce portal-origin boundaries in `backend/app/security.py` (`portal_origin_middleware` and `_enforce_actor_portal`) so requests carrying a known portal `Origin` cannot access endpoints or mint sessions belonging to another role (`403 FORBIDDEN_PORTAL_ORIGIN`).
   - Add HMAC-SHA256 signed session tokens and `HttpOnly; SameSite=Lax` cookies (`POST/GET/DELETE /api/auth/session`) in `backend/app/auth.py` and `backend/app/main.py`. Keep `AUTH_ALLOW_DEMO_HEADERS` configurable (`true` by default for existing F5/F7 local and CI compatibility; set `false` in production to reject raw `X-User-*` headers with `401 AUTH_REQUIRED`).

## Alternatives

- **Path-based routing in one SPA (`/`, `/partner`, `/admin`):** Simpler to deploy, but shares `localStorage`, `sessionStorage`, and cookies across all roles on the same origin, and leaves Admin/Partner UI code reachable from the Customer origin.
- **Keep Vercel per-app hosting:** Three separate Vercel projects also isolate origins, but adds external build-minute/team constraints when the team already operates a GCP Nginx VM. Keeping `vercel.json` `ignoreCommand` per app root preserves compatibility if Vercel is ever revisited while running builds cleanly on GitHub Actions/GCP.
- **Database-backed session table:** Stronger immediate server-side revocation, but would alter the frozen PostgreSQL schema (`migration_baseline.json`) and require an extra DB round-trip per request. Stateless signed tokens satisfy current PA4 needs without schema drift and can be swapped behind `get_current_actor()` when F1 magic-link persistence lands.

## Consequences

- Browser storage (`sessionStorage` access tokens and `localStorage` state) is isolated per portal origin, and Customer browsers never download Partner or Admin JS bundles.
- Production deployments must configure `AUTH_SECRET_KEY`, `CORS_ALLOW_ORIGINS`, and `AUTH_ALLOW_DEMO_HEADERS=false` in the backend `.env`, and provision Let's Encrypt TLS certificates for `dinevina-partner.duckdns.org` and `dinevina-admin.duckdns.org` on the GCP VM before enabling the Nginx virtual hosts.
- When F1 magic-link delivery (`src/specs/006-f1-accounts-profiles/`) is implemented, `POST /api/auth/session` should be replaced or gated behind `AUTH_ALLOW_DEMO_LOGIN=false` so sessions are issued only after verified email links.
