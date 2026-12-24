# F1 account screens — frontend (#103)

_Performed by: Võ Mỹ Ngọc · Reviewed by: Hoàng Cao Phong · Edited by: Võ Mỹ Ngọc_

UI for registration, sign-in, password recovery, profile and role-separated portals, built from the "UI-UX DineVina" Figma file. Backend integration is now wired to the real FastAPI auth APIs documented in [docs/f1-account-auth.md](./f1-account-auth.md) and [ADR 0005](./adr/0005-f1-real-authentication-and-venue-memberships.md).

## Screens

| Portal | Screen | Where |
| --- | --- | --- |
| Customer (`apps/web`) | Passport popup: sign in, register, forgot password, reset link sent; wrong-portal alert | `apps/web/src/auth/PassportModal.tsx`, `PassportForms.tsx` |
| Customer | Profile & preferences (name, phone, cuisine, area, budget, group size), sign out | `apps/web/src/auth/ProfileModal.tsx` |
| Customer | Full-page sign-in at `/login/user` | `apps/web/src/auth/CustomerLoginPage.tsx` |
| Customer | Set a new password from the e-mailed link at `/dat-lai-mat-khau?token=…`: form, mismatch error, success, expired link with resend (Figma section C6) | `apps/web/src/auth/ResetPasswordPage.tsx` |
| Partner (`apps/partner`) | Sign in, partner registration, "account ready" steps, forgot password, role-specific wrong-portal banner | `apps/partner/src/auth/PartnerAuthPage.tsx` |
| Admin (`apps/admin`) | Admin Console sign-in with generic rejection banner | `apps/admin/src/auth/AdminSignInPage.tsx` |
| Partner / Admin | 404 inside the portal for unknown paths | `StatusScreen` in `packages/shared` |

Shared pieces live in `packages/shared`: `AuthField`, `AuthSplitLayout`, `AuthBanner`, `ForgotPasswordForm`, `ResetLinkSent`, `StatusScreen` (403/404), `SessionExpiredDialog`, form rules in `auth/authValidation.ts`, icons in `assets/icons/` (Lucide, ISC) and styles in `styles/auth.css`. `StatusScreen` with `code="403 · …"` and `SessionExpiredDialog` are ready for the backend to show on `403` and `401` responses.

## Integration points for the backend

| Module | Functions to replace | Expected results |
| --- | --- | --- |
| `apps/web/src/auth/customerAuth.ts` | `signInCustomer`, `registerCustomer`, `requestPasswordReset`, `resetPassword`, `saveCustomerProfile` | `ok`, or `invalid_credentials` (optional `attemptsLeft`), `wrong_portal`, `email_taken`, `invalid_token` (reset link expired/used/tampered), `unavailable` |
| `apps/partner/src/auth/partnerAuth.ts` | `signInPartner`, `registerPartner`, `requestPartnerPasswordReset` | same reasons; `wrong_portal` carries the email and server-provided role; customers are directed to the customer portal, administrators to the admin portal, and unknown roles receive a neutral message; venue scope must come from the server |
| `apps/admin/src/auth/adminAuth.ts` | `signInAdmin` | `ok`, `rejected` (never say which part was wrong), `unavailable` |

The password-reset e-mail must link to `https://<customer portal>/dat-lai-mat-khau?token=<single-use token>`; a missing token opens the "link expired" state directly.

Form rules (client side only, the API must repeat them): email format; Vietnamese phone `0/+84` + 9 digits; customer password ≥ 8 characters with letters and digits; partner password also needs upper- and lower-case letters; registration requires matching confirmation and, for partners, the authorisation checkbox.

## Authentication behaviour

- Demo session issuance (`POST /api/auth/session`) and raw `X-User-*` actor headers have been removed.
- All three portals authenticate against `/api/auth/login`, `/api/auth/register`, `/api/auth/partner/register`, `/api/auth/forgot-password`, `/api/auth/reset-password`, and `/api/me`.
- Partner venue scope comes strictly from the database table `user_venue_memberships`; the old venue picker remains removed from sign-in (#58).
- Playwright helpers in `tests-e2e/support/auth.ts` use real seeded accounts and API registration.

## Password visibility toggle (#179)

Every `AuthField` with `type="password"` renders an eye button inside the field, so all password inputs in the three portals (sign in, register, reset password, partner registration, admin sign in) get it without per-screen code.

- Hidden by default; the button switches the input between `password` and `text`, keeps the typed value and does not submit the form.
- Each field keeps its own state (e.g. "Mật khẩu" and "Nhập lại mật khẩu" toggle independently).
- Accessible name "Hiện mật khẩu" / "Ẩn mật khẩu", `aria-pressed`, `aria-controls`; reachable by Tab and Enter/Space. The browser's built-in reveal button in Edge is hidden to avoid two eyes.
- Styles: `.auth-password`, `.auth-password-toggle` in `packages/shared/src/styles/auth.css`. E2E: `tests-e2e/password-visibility.spec.ts`.

## Password confirmation on sign-up (#224)

Customer and partner registration both use `NewPasswordFields` (`packages/shared`), which renders "Mật khẩu" and "Nhập lại mật khẩu" and compares them while the user types. Partner registration did not have a confirmation field before.

- Different values show "Mật khẩu nhập lại chưa khớp."; equal values show "Mật khẩu đã khớp.". Editing either field compares again.
- While the confirmation is still a correct beginning of the password, no error shows until the field loses focus.
- Submitting with an empty or different confirmation is blocked and no request is sent. The confirmation is a client-side check only and is not sent to the API.
- The "check your email" message after customer registration uses the dialog's standard padding. E2E: `tests-e2e/password-confirm.spec.ts`.

## How to check

```bash
npm run build
npm run test:e2e
```

Then open `http://127.0.0.1:5173/login/user`, `http://127.0.0.1:5174` and `http://127.0.0.1:5175`.
