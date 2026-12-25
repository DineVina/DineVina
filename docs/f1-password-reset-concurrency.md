# F1 Password Reset Token Concurrency and Single-Use Locking Invariants

## Context

Formal verification of the F1 password reset flow (modeled in TLA+ and checked with TLC) identified a check-then-update race condition violating `Inv_ResetTokenSingleUse` when concurrent transactions execute against PostgreSQL without row-level locking:

| Invariant | Risk if Violated | Guard Enforced |
| --- | --- | --- |
| `Inv_ResetTokenSingleUse` | Two concurrent `POST /api/auth/reset-password` requests carrying the same valid token (or a `reset_password_with_token` racing with `request_password_reset`) can both read `used_at IS NULL` under `READ COMMITTED` before either commits, allowing the same token to be consumed twice or a superseded token to overwrite a newly requested reset. | Serialize issuance (`request_password_reset`) and consumption (`reset_password_with_token`) on PostgreSQL with `SELECT ... FOR UPDATE` in a canonical lock order, and re-verify token validity and user status under lock before mutating state. |

## 1. Canonical Lock Order (`users` -> `password_reset_tokens`)

Both `request_password_reset` and `reset_password_with_token` in `backend/app/auth_service.py` follow the same deadlock-free lock ordering established in `backend/app/email_verification.py` (`issue_verification`, `verify_email`, `resend_verification`):

1. **`request_password_reset`**:
   - Locks the active `users` row (`UserModel`) first.
   - Locks all existing unused `password_reset_tokens` rows (`PasswordResetTokenModel` where `used_at IS NULL`) for that user.
   - Marks existing unused tokens as `used_at = now` and inserts the newly issued reset token within the same transaction.
2. **`reset_password_with_token`**:
   - Performs an unlocked lookup of `PasswordResetTokenModel.user_id` by `token_hash` to identify the target account.
   - Acquires the row lock on `users` (`UserModel.id == user_id`) **first**.
   - Acquires the row lock on `password_reset_tokens` (`PasswordResetTokenModel.token_hash == token_hash`) **second**.
   - Re-checks `record is None`, `record.used_at is not None`, `_ensure_utc(record.expires_at) <= now`, `user is None`, and `user.status != "active"` while holding both locks.
   - Validates the new password, updates `password_hash`, increments `token_version` (revoking prior sessions), clears lockout counters, sets `record.used_at = now`, and commits.

Because every mutating path locks `users` before `password_reset_tokens`, concurrent `request_password_reset` and `reset_password_with_token` calls for the same account cannot form a lock-order cycle and therefore cannot deadlock. Under PostgreSQL `READ COMMITTED`, a waiting transaction blocked on the `users` lock observes the latest committed `used_at` value when it acquires the `password_reset_tokens` lock and rejects replays with HTTP `400` (`INVALID_RESET_TOKEN`).

## 2. PostgreSQL vs. SQLite Behavior

- **PostgreSQL (`db.bind.dialect.name == "postgresql"`):** `_is_postgresql(db)` returns `True`, so `.with_for_update()` is applied to the `users` and `password_reset_tokens` queries, emitting `SELECT ... FOR UPDATE`.
- **SQLite (local development and test suites):** `_is_postgresql(db)` returns `False`, so `.with_for_update()` is omitted cleanly while preserving single-use validation and `token_version` revocation semantics.

## 3. Verification

Run backend lint and tests:

```bash
PYTHONPATH=backend .venv/bin/ruff check backend/app backend/tests
PYTHONPATH=backend .venv/bin/pytest backend/tests/test_f1_auth.py -q
PYTHONPATH=backend .venv/bin/pytest backend/tests -q
```
