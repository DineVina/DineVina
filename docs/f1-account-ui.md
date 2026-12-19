# F1 account screens — frontend (#103)

_Performed by: Võ Mỹ Ngọc · Reviewed by: Hoàng Cao Phong · Edited by: Võ Mỹ Ngọc_

UI for registration, sign-in, password recovery, profile and role-separated portals, built from the "UI-UX DineVina" Figma file. This change is **frontend only**: every screen calls a small integration module that still opens the existing demo session (`POST /api/auth/session`). The backend part of #103 replaces those function bodies; no screen needs to change.

## Screens

| Portal | Screen | Where |
| --- | --- | --- |
| Customer (`apps/web`) | Passport popup: sign in, register, forgot password, reset link sent; wrong-portal alert | `apps/web/src/auth/PassportModal.tsx`, `PassportForms.tsx` |
| Customer | Profile & preferences (name, phone, cuisine, area, budget, group size), sign out | `apps/web/src/auth/ProfileModal.tsx` |
| Customer | Full-page sign-in at `/login/user` | `apps/web/src/auth/CustomerLoginPage.tsx` |
| Customer | Set a new password from the e-mailed link at `/dat-lai-mat-khau?token=…`: form, mismatch error, success, expired link with resend (Figma section C6) | `apps/web/src/auth/ResetPasswordPage.tsx` |
| Partner (`apps/partner`) | Sign in, partner registration, "account ready" steps, forgot password, customer-account banner | `apps/partner/src/auth/PartnerAuthPage.tsx` |
| Admin (`apps/admin`) | Admin Console sign-in with generic rejection banner | `apps/admin/src/auth/AdminSignInPage.tsx` |
| Partner / Admin | 404 inside the portal for unknown paths | `StatusScreen` in `packages/shared` |

Shared pieces live in `packages/shared`: `AuthField`, `AuthSplitLayout`, `AuthBanner`, `ForgotPasswordForm`, `ResetLinkSent`, `StatusScreen` (403/404), `SessionExpiredDialog`, form rules in `auth/authValidation.ts`, icons in `assets/icons/` (Lucide, ISC) and styles in `styles/auth.css`. `StatusScreen` with `code="403 · …"` and `SessionExpiredDialog` are ready for the backend to show on `403` and `401` responses.

## Integration points for the backend

| Module | Functions to replace | Expected results |
| --- | --- | --- |
| `apps/web/src/auth/customerAuth.ts` | `signInCustomer`, `registerCustomer`, `requestPasswordReset`, `resetPassword`, `saveCustomerProfile` | `ok`, or `invalid_credentials` (optional `attemptsLeft`), `wrong_portal`, `email_taken`, `invalid_token` (reset link expired/used/tampered), `unavailable` |
| `apps/partner/src/auth/partnerAuth.ts` | `signInPartner`, `registerPartner`, `requestPartnerPasswordReset` | same reasons; `wrong_portal` carries the customer email; venue scope must come from the server |
| `apps/admin/src/auth/adminAuth.ts` | `signInAdmin` | `ok`, `rejected` (never say which part was wrong), `unavailable` |

The password-reset e-mail must link to `https://<customer portal>/dat-lai-mat-khau?token=<single-use token>`; a missing token opens the "link expired" state directly.

Form rules (client side only, the API must repeat them): email format; Vietnamese phone `0/+84` + 9 digits; customer password ≥ 8 characters with letters and digits; partner password also needs upper- and lower-case letters; registration requires matching confirmation and, for partners, the authorisation checkbox.

## Demo behaviour until the backend lands

- Any password that passes the form rules signs in. The part of the email before `@` becomes the demo user id.
- Partner demo sessions own `v-hcmc-001` and `v-hcmc-002`; the old venue picker was removed from the sign-in form (see #58).
- Playwright helpers for these screens are in `tests-e2e/support/auth.ts`.

## How to check

```bash
npm run build
npm run test:e2e
```

Then open `http://127.0.0.1:5173/login/user`, `http://127.0.0.1:5174` and `http://127.0.0.1:5175`.
