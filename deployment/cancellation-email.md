# Partner cancellation email

An authorized partner cancellation queues one email in the same transaction when the reservation contact matches the booking customer's verified account email. The cancellation still succeeds if the customer omitted an email, used another address, or has no verified email. The partner's reason is the customer message. The plain-text message contains a link to the configured DineVina homepage.

The email labels the reserved date and time separately from the cancellation time. The cancellation time comes from the reservation status history and is displayed in Vietnam time; it is omitted if the history is unavailable. Retries do not change it. Deploy the worker image as well as the API to update the email template.

Email delivery is disabled by default. The API requires a signed partner session and current venue membership. Cancellation requires a verified booking contact to enqueue delivery. The worker uses migration `0009_verify_cancellation_recipients.sql` to identify entries queued with that check. It marks older pending entries and entries whose recipient fails revalidation as `failed` without trying SMTP. A manually activated account does not count as email-verified.

Deploy the updated API and apply migrations before starting the updated worker. Configure `CANCELLATION_EMAIL_ENABLED=true`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM` (the sender authorized for the Google account), and `DINEVINA_PUBLIC_URL` (HTTPS). Keep credentials in the deployment secret store, not Git. Run `PYTHONPATH=backend python -m app.cancellation_email` as a supervised separate process with the same database and environment. Alternatively use the separate `deployment/compose.smtp.yaml` Compose project below. The worker polls every 10 seconds, uses Gmail SMTP with STARTTLS on port 587, and retries failures up to five attempts (2, 4, 8, and 16 minutes); `failed` rows require operator investigation. Cancellation succeeds while the worker is offline; pending rows remain in the database. `sent` means SMTP accepted the message, not that it reached the inbox. A timeout or crash after SMTP acceptance can lead to a duplicate on retry. PostgreSQL row locks prevent concurrent workers processing the same row at the same time; this does not provide exactly-once SMTP delivery.

Useful checks: `PYTHONPATH=backend .venv/bin/pytest backend/tests -q` and `./scripts/frontend.sh test:e2e`. Automated tests mock SMTP; no real messages are sent. PostgreSQL migration tests require a disposable database as described in `backend/migrations/README.md`.

## Reservation expiry emails

The same worker process and settings also deliver the emails queued when a pending request expires after 60 minutes for new requests (existing stored deadlines remain unchanged) (table `reservation_expiry_emails`, migration `0010_reservation_expiry_emails.sql`). There is no separate switch: `CANCELLATION_EMAIL_ENABLED=true` turns on both. Apply the migration and upgrade the worker image together with the API; an older worker ignores the new queue. The API itself expires overdue requests every 60 seconds and needs no extra process.

Row states are `pending`, `sent`, and `failed` (five failed attempts, or the recipient is no longer eligible). Pending notices are retained when the worker is offline. To see the queue without reading addresses:

```sql
SELECT audience, status, count(*) FROM reservation_expiry_emails GROUP BY 1, 2;
```

## Optional Compose worker

The worker is separate from the API rollout and is not started automatically. After the API deployment, credential setup and the database migration, use a protected environment file with the same `DATABASE_URL`, `IMAGE_REPOSITORY` and `IMAGE_TAG` as the deployed API, plus the SMTP settings above. Then start the worker explicitly:

```bash
docker compose --project-name dinevina-mail --env-file /path/to/protected-env -f deployment/compose.smtp.yaml up -d
```

Keep `CANCELLATION_EMAIL_ENABLED=false` until the delivery prerequisites are satisfied; do not start the worker while disabled because it exits and the restart policy will retry it. To stop delivery, run the same command with `stop` instead of `up -d`. The worker uses its own Compose project so the API rollout's orphan cleanup does not remove it. It joins the existing `dinevina-dev_default` network to reach the database tunnel; set `DINEVINA_BACKEND_NETWORK` only if the backend network has a different name. Upgrade the worker image deliberately alongside the API and inspect worker logs and failed rows. Do not print the expanded Compose configuration, which contains credentials.

The SMTP login must be an account authorized to send from `SMTP_FROM`. For Gmail SMTP password login, use a Google app password when available; account policy may prevent school or organization accounts from creating one. See [Google's app password guidance](https://support.google.com/accounts/answer/185833). Never use the normal account password or commit credentials.

## Local live SMTP E2E

`tests-e2e/smtp-live.spec.ts` sends a real cancellation email to an explicitly authorized inbox set via `SMTP_LIVE_RECIPIENT` when `SMTP_LIVE_E2E=1`. The default test suite skips it. Use only with an isolated local stack and the disposable PostgreSQL instance at Unix socket `/tmp`, port `55450`, database and role `dinevina_local`. Start the local SMTP worker with credentials in the environment and point it to that same database. Run:

```bash
SMTP_LIVE_E2E=1 SMTP_LIVE_RECIPIENT="approved-inbox@example.test" \
  ./scripts/frontend.sh test:e2e tests-e2e/smtp-live.spec.ts
```

The test creates and confirms a reservation, cancels it through the partner portal, then waits for the outbox to report `sent`. Then confirm receipt in the authorized inbox using the reservation code in the subject. Every explicit run can send a new real email.
