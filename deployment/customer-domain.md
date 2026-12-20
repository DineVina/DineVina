# Customer portal domain

The canonical customer portal is `https://dinevina.duckdns.org`. The GCP Nginx template serves the new hostname using its own TLS certificate and redirects the former `dinevina-demo.duckdns.org` hostname to it. Provision and verify both certificates before applying the template; validate with `nginx -t` and follow the existing GCP deployment runbook. The live VM already has these server names and certificate paths, but deploying repository changes is a separate operation.

The backend's default CORS list and customer portal classification support both origins during migration. Deployments that set `CORS_ALLOW_ORIGINS` or `WEB_PORTAL_ORIGINS` explicitly must add the new customer origin to those settings too; environment overrides take precedence over defaults. `DINEVINA_PUBLIC_URL` should use the new canonical domain for links. Do not assume updating `.env.example` changes the deployed secrets or Nginx.

Check CORS and role boundaries with `PYTHONPATH=backend .venv/bin/pytest backend/tests/test_auth_cross_origin.py backend/tests/test_rbac_roles.py -q`, and verify the old hostname redirects and the new hostname serves the application after rollout.
