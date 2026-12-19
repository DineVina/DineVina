import { createAuthSession, normalizePhone } from '@dinevina/shared'

// Integration seam for F1 (#103) in the Partner Portal. The UI only calls
// these functions. They keep the existing demo session (role partner_staff,
// demo venues) until the backend replaces each body with the real
// /api/auth/* calls; venue scope must then come from the server, never the UI.

export type PartnerSession = { userId: string; displayName: string; venueIds: string[] }

export type PartnerAuthFailure =
  | { ok: false; reason: 'invalid_credentials' }
  | { ok: false; reason: 'wrong_portal'; email: string }
  | { ok: false; reason: 'email_taken' }
  | { ok: false; reason: 'unavailable' }

const DEMO_VENUES = ['v-hcmc-001', 'v-hcmc-002']

export async function signInPartner(
  identifier: string,
  password: string,
  remember = false,
): Promise<{ ok: true; session: PartnerSession } | PartnerAuthFailure> {
  void password
  void remember
  const value = identifier.trim()
  const userId = value.includes('@') ? value.split('@')[0] : `partner-${normalizePhone(value)}`
  try {
    const created = await createAuthSession({ user_id: userId, role: 'partner_staff', venue_ids: DEMO_VENUES })
    const venueIds = created.owned_venue_ids.length > 0 ? created.owned_venue_ids : DEMO_VENUES
    return { ok: true, session: { userId: created.user_id, displayName: userId, venueIds } }
  } catch {
    return { ok: false, reason: 'unavailable' }
  }
}

export type PartnerRegistration = {
  venueName: string
  contactName: string
  phone: string
  email: string
  password: string
}

export async function registerPartner(input: PartnerRegistration): Promise<{ ok: true } | PartnerAuthFailure> {
  void input
  return { ok: true }
}

export async function requestPartnerPasswordReset(email: string): Promise<string | undefined> {
  void email
  return undefined
}
