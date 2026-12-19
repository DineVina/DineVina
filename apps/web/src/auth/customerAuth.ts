import { createAuthSession, demoCustomerId, normalizePhone } from '@dinevina/shared'

// Integration seam for F1 (#103). The UI only talks to these functions.
// They currently keep the existing demo session so the portal stays usable;
// the backend integration replaces each body with the real /api/auth/* and
// /api/me calls and maps server errors onto the result types below.

export type CustomerAccount = { name: string; email: string; phone?: string; customerId: string }

export type AuthFailure =
  | { ok: false; reason: 'invalid_credentials'; attemptsLeft?: number }
  | { ok: false; reason: 'wrong_portal' }
  | { ok: false; reason: 'email_taken' }
  | { ok: false; reason: 'unavailable' }

export type AuthResult = { ok: true; account: CustomerAccount } | AuthFailure

export type CustomerProfile = {
  name: string
  phone: string
  cuisines: string[]
  area: string
  budget: string
  groupSize: string
}

async function openDemoSession(name: string, email: string, phone?: string): Promise<AuthResult> {
  const customerId = demoCustomerId(email)
  try {
    await createAuthSession({ user_id: customerId, role: 'customer' })
  } catch {
    // The demo session is best-effort when the UI runs without a backend.
  }
  return { ok: true, account: { name, email, phone, customerId } }
}

export async function signInCustomer(identifier: string, password: string, remember = false): Promise<AuthResult> {
  void password
  void remember
  const value = identifier.trim()
  const email = value.includes('@') ? value : `${normalizePhone(value)}@phone.dinevina.vn`
  return openDemoSession(value.includes('@') ? value.split('@')[0] : value, email)
}

export async function registerCustomer(input: {
  name: string
  email: string
  phone: string
  password: string
}): Promise<AuthResult> {
  return openDemoSession(input.name.trim(), input.email.trim(), normalizePhone(input.phone))
}

export async function requestPasswordReset(email: string): Promise<{ ok: true } | AuthFailure> {
  void email
  return { ok: true }
}

/** Sets a new password from the e-mailed link. `invalid_token` covers expired, used or tampered links. */
export async function resetPassword(
  token: string,
  password: string,
): Promise<{ ok: true; email: string } | { ok: false; reason: 'invalid_token' } | AuthFailure> {
  void password
  if (!token) return { ok: false, reason: 'invalid_token' }
  return { ok: true, email: 'minhanh@dinevina.vn' }
}

export async function saveCustomerProfile(profile: CustomerProfile): Promise<{ ok: true } | AuthFailure> {
  void profile
  return { ok: true }
}
