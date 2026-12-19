# Partner cancellation email

A partner cancellation queues one email in the same database transaction when the reservation has a contact email. Existing reservations without an email are cancelled without an email; no address is guessed. The partner's reason is also the customer message, and the demo account name is used as the partner name. The plain-text message contains a link to the configured DineVina homepage.

Email delivery is disabled by default. The role portals use signed sessions, but the session issuer and actor headers are still demo-only: identities, venue ownership, and contact emails are not verified. **Do not enable delivery on an exposed environment until the separate identity work verifies customer email and enforces partner authorization.**

For an authorized, verified deployment, apply migrations and configure `CANCELLATION_EMAIL_ENABLED=true`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM` (the sender authorized for the Google account), and `DINEVINA_PUBLIC_URL` (HTTPS). Keep credentials in the deployment secret store, not Git. Run `PYTHONPATH=backend python -m app.cancellation_email` as a supervised separate process with the same database and environment. Alternatively use the separate `deployment/compose.smtp.yaml` Compose project below. The worker polls every 10 seconds, uses Gmail SMTP with STARTTLS on port 587, and retries failures up to five attempts (2, 4, 8, and 16 minutes); `failed` rows require operator investigation. Cancellation succeeds while the worker is offline; pending rows remain in the database. `sent` means SMTP accepted the message, not that it reached the inbox. A timeout or crash after SMTP acceptance can lead to a duplicate on retry. PostgreSQL row locks prevent concurrent workers processing the same row at the same time; this does not provide exactly-once SMTP delivery.

Useful checks: `PYTHONPATH=backend .venv/bin/pytest backend/tests -q` and `./scripts/frontend.sh test:e2e`. Automated tests mock SMTP; no real messages are sent. PostgreSQL migration tests require a disposable database as described in `backend/migrations/README.md`.

## Optional Compose worker

The worker is separate from the API rollout and is not started automatically. After identity verification, credential setup and the database migration, use a protected environment file with the same `DATABASE_URL`, `IMAGE_REPOSITORY` and `IMAGE_TAG` as the deployed API, plus the SMTP settings above. Then start the worker explicitly:

```bash
docker compose --project-name dinevina-mail --env-file /path/to/protected-env -f deployment/compose.smtp.yaml up -d
```

Keep `CANCELLATION_EMAIL_ENABLED=false` until the delivery prerequisites are satisfied; do not start the worker while disabled because it exits and the restart policy will retry it. To stop delivery, run the same command with `stop` instead of `up -d`. The worker uses its own Compose project so the API rollout's orphan cleanup does not remove it. It joins the existing `dinevina-dev_default` network to reach the database tunnel; set `DINEVINA_BACKEND_NETWORK` only if the backend network has a different name. Upgrade the worker image deliberately alongside the API and inspect worker logs and failed rows. Do not print the expanded Compose configuration, which contains credentials.

The SMTP login must be an account authorized to send from `SMTP_FROM`. For Gmail SMTP password login, use a Google app password when available; account policy may prevent school or organization accounts from creating one. See [Google's app password guidance](https://support.google.com/accounts/answer/185833). Never use the normal account password or commit credentials.

## Local live SMTP E2E

`tests-e2e/smtp-live.spec.ts` sends a real cancellation email to `luongthiennhana2@gmail.com` only when `SMTP_LIVE_E2E=1` is explicitly set; the default test suite skips it. Use only with an isolated local stack and the disposable PostgreSQL instance at Unix socket `/tmp`, port `55450`, database and role `dinevina_local`. Start the local SMTP worker with credentials in the environment and point it to that same database. Run:

```bash
SMTP_LIVE_E2E=1 ./scripts/frontend.sh test:e2e tests-e2e/smtp-live.spec.ts
```

The test creates and confirms a reservation, cancels it through the partner portal, then waits for the outbox to report `sent`. This confirms SMTP acceptance; it does not verify inbox delivery. Every explicit run can send a new real email.
