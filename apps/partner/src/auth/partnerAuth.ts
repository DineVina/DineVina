import {
  AuthApiError,
  loginWithPassword,
  normalizePhone,
  registerPartnerAccount,
  requestPasswordResetApi,
} from '@dinevina/shared'

export type PartnerSession = { userId: string; displayName: string; venueIds: string[] }

export type PartnerAuthFailure =
  | { ok: false; reason: 'invalid_credentials' }
  | { ok: false; reason: 'wrong_portal'; email: string; role?: string }
  | { ok: false; reason: 'email_taken' }
  | { ok: false; reason: 'phone_taken' }
  | { ok: false; reason: 'verification_delivery_failed' }
  | { ok: false; reason: 'unavailable' }

export async function signInPartner(
  identifier: string,
  password: string,
  remember = false,
): Promise<{ ok: true; session: PartnerSession } | PartnerAuthFailure> {
  try {
    const session = await loginWithPassword({
      identifier: identifier.trim(),
      password,
      portal: 'partner',
      remember,
    })
    return {
      ok: true,
      session: {
        userId: session.user_id,
        displayName: session.full_name || session.user_id,
        venueIds: session.owned_venue_ids,
      },
    }
  } catch (error) {
    if (error instanceof AuthApiError) {
      if (error.code === 'WRONG_PORTAL') {
        return { ok: false, reason: 'wrong_portal', email: error.email || identifier.trim(), role: error.role }
      }
      if (error.code === 'INVALID_CREDENTIALS' || error.code === 'ACCOUNT_LOCKED') {
        return { ok: false, reason: 'invalid_credentials' }
      }
    }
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
  try {
    await registerPartnerAccount({
      venue_name: input.venueName.trim(),
      contact_name: input.contactName.trim(),
      phone: normalizePhone(input.phone),
      email: input.email.trim(),
      password: input.password,
    })
    return { ok: true }
  } catch (error) {
    if (error instanceof AuthApiError) {
      if (error.code === 'EMAIL_TAKEN') return { ok: false, reason: 'email_taken' }
      if (error.code === 'PHONE_TAKEN') return { ok: false, reason: 'phone_taken' }
      if (error.code === 'VERIFICATION_DELIVERY_FAILED') return { ok: false, reason: 'verification_delivery_failed' }
    }
    return { ok: false, reason: 'unavailable' }
  }
}

export async function requestPartnerPasswordReset(email: string): Promise<string | undefined> {
  try {
    await requestPasswordResetApi(email.trim())
    return undefined
  } catch {
    return 'Chưa gửi được yêu cầu đặt lại mật khẩu, vui lòng thử lại.'
  }
}
