# GCP Multi-Portal Frontend Hosting & Selective Builds

This directory configures role-separated frontend hosting directly on the GCP Nginx VM (`8.231.251.62`) without Vercel in the serving path. See [ADR 0003](../../docs/adr/0003-monorepo-role-subdomains-and-cross-origin-auth.md) for the architectural decision.

## 1. Workspace & Domain Mapping

| Role / Portal | Workspace | Local Dev URL | Production URL (GCP) | Nginx Static Root | Allowed API Scope |
| --- | --- | --- | --- | --- | --- |
| Customer | `apps/web` (`@dinevina/web`) | http://127.0.0.1:5173 | https://dinevina.duckdns.org | `/var/www/dinevina-web` | `/api/venues`, `/api/reservations`, `/api/auth`, `/api/health` |
| Partner (`partner_staff`) | `apps/partner` (`@dinevina/partner`) | http://127.0.0.1:5174 | https://dinevina-partner.duckdns.org | `/var/www/dinevina-partner` | `/api/partner/*`, `/api/venues`, `/api/auth`, `/api/health` |
| Admin (`administrator`) | `apps/admin` (`@dinevina/admin`) | http://127.0.0.1:5175 | https://dinevina-admin.duckdns.org | `/var/www/dinevina-admin` | `/api/admin/*`, `/api/venues`, `/api/auth`, `/api/health` |
| Shared package | `packages/shared` (`@dinevina/shared`) | — | — | — | Triggers all 3 app builds on change |

## 2. Selective Build via `ignoreCommand`

Each app keeps `vercel.json` at its root (`apps/<name>/vercel.json`) with:

```json
"ignoreCommand": "test -n \"$VERCEL_GIT_PREVIOUS_SHA\" && git cat-file -e \"$VERCEL_GIT_PREVIOUS_SHA^{commit}\" && git diff --quiet \"$VERCEL_GIT_PREVIOUS_SHA\" HEAD -- . ../../packages/shared"
```

`scripts/gcp/build-changed-apps.sh` runs each app's `ignoreCommand` from its Root Directory (`apps/web`, `apps/partner`, `apps/admin`):

```bash
# Build only apps modified since HEAD~1 (plus packages/shared dependencies) and stage output
bash scripts/gcp/build-changed-apps.sh --prev-sha HEAD~1 --stage-dir gcp-dist

# Force-build all 3 portals
bash scripts/gcp/build-changed-apps.sh --all --stage-dir gcp-dist
```

In CI, `.github/workflows/deploy-gcp-frontend.yml` runs on pushes to `dev` touching `apps/**` or `packages/shared/**`, builds only the changed apps, and uploads them to `/var/www/dinevina-{web,partner,admin}` on the GCP VM via the restricted `/usr/local/sbin/dinevina-frontend-deploy` helper when the `gcp-frontend` environment secrets (`GCP_HOST`, `GCP_USER`, `GCP_SSH_KEY`, `GCP_KNOWN_HOSTS`) are configured.

## 3. Nginx Setup on GCP VM

The customer portal canonical domain is `dinevina.duckdns.org`. The site template routes all three portals’ API requests to the EC2 traffic proxy on port `8082`. Before installing the template, complete the [traffic proxy bootstrap and cutover](../traffic/README.md#one-time-setup-for-a-new-installation) and confirm the GCP VM can reach port 8082. The legacy API on port 8080 is stopped after the first slot switch. Reconcile the public origins and TLS certificates with the live portal configuration.

1. Point DuckDNS A records for `dinevina.duckdns.org`, `dinevina-partner.duckdns.org`, and `dinevina-admin.duckdns.org` to `8.231.251.62`.
2. Obtain TLS certificates for the two new domains (while port 80 is reachable):
   ```bash
   sudo certbot certonly --nginx -d dinevina-partner.duckdns.org -d dinevina-admin.duckdns.org
   ```
3. Prepare static directories and install the Nginx site configuration:
   ```bash
   sudo mkdir -p /var/www/dinevina-web /var/www/dinevina-partner /var/www/dinevina-admin
   sudo cp deployment/gcp-frontend/nginx-sites.conf /etc/nginx/sites-available/dinevina-portals
   sudo ln -sfn /etc/nginx/sites-available/dinevina-portals /etc/nginx/sites-enabled/dinevina-portals
   sudo nginx -t && sudo systemctl reload nginx
   ```
4. If the previous `dinevina-frontend-failover` snippet was enabled on `dinevina-demo.duckdns.org`, replace its include with `dinevina-portals` after verifying the initial build is deployed to `/var/www/dinevina-web`, and disable `dinevina-frontend-sync.timer`.

### Frontend assets during a release

The deploy helper keeps one previous bundle per portal in its `.prev` directory.
Nginx checks the active bundle first for `/assets/` and then the previous bundle
for the same portal. This lets a tab opened before a rollout load hashed chunks
from the preceding release. Missing assets return HTTP 404. The HTML entry point
requires revalidation on each navigation, while resolved hashed assets stay
cacheable. The next deployment replaces the previous bundle.

Apply the Nginx template with `nginx -t` and reload it on the VM. The frontend
upload workflow swaps bundle directories and does not install Nginx configuration.
After two distinct rollout builds, request a hashed chunk unique to the preceding
build using the same portal hostname and confirm HTTP 200. Verify that a nonexistent
chunk returns HTTP 404 and a fresh navigation gets the current HTML. Check the space
used by the active and previous bundles with `du -sh /var/www/dinevina-*`.

This protects requests for assets from one earlier release. The brief directory
swap and failures of GCP, DNS, EC2 or PostgreSQL remain separate recovery cases;
see [ADR 0010](../../docs/adr/0010-availability-scope-and-recovery.md).

`test_nginx_assets.py` runs this template in an Nginx container and checks these
rules for all three portals. It needs Docker and OpenSSL:

```bash
python3 -m unittest discover -s deployment/gcp-frontend -p 'test_*.py' -v
```

## 4. Backend Cross-Origin & Auth Environment

Update the backend `.env` (see `.env.example`) when enforcing strict production auth:

```dotenv
DINEVINA_ENV=production
CORS_ALLOW_ORIGINS=https://dinevina.duckdns.org,https://dinevina-partner.duckdns.org,https://dinevina-admin.duckdns.org
AUTH_SECRET_KEY=<32+ byte random secret>
ENFORCE_PORTAL_ORIGIN_BOUNDARY=true
PASSWORD_RESET_EMAIL_ENABLED=false
DINEVINA_PUBLIC_URL=https://dinevina.duckdns.org
```

## 5. Verification

- After installing or reloading the site, verify that `/api/health` on each HTTPS portal returns HTTP 200 and reports the active slot in `X-DineVina-Upstream`. Check `/api/venues` and `/api/venues/filters` on the customer portal to confirm discovery reaches the backend.

- Selective build logic: `python3 -m unittest discover -s deployment/gcp-frontend -p 'test_*.py' -v`
- Backend CORS, signed session, & origin-isolation tests: `PYTHONPATH=backend .venv/bin/pytest backend/tests/test_auth_cross_origin.py -q`
- Full-stack Playwright E2E across all 3 portals (`:5173`, `:5174`, `:5175`): `./scripts/frontend.sh test:e2e`
