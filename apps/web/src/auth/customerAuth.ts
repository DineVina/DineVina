import {
  AuthApiError,
  getMyProfile,
  loginWithPassword,
  normalizePhone,
  registerCustomerAccount,
  requestPasswordResetApi,
  resetPasswordApi,
  updateMyProfile,
} from '@dinevina/shared'

export type CustomerAccount = { name: string; email: string; phone?: string; customerId: string }

export type AuthFailure =
  | { ok: false; reason: 'invalid_credentials'; attemptsLeft?: number }
  | { ok: false; reason: 'wrong_portal' }
  | { ok: false; reason: 'email_taken' }
  | { ok: false; reason: 'phone_taken' }
  | { ok: false; reason: 'verification_delivery_failed' }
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

function mapFailure(error: unknown): AuthFailure {
  if (error instanceof AuthApiError) {
    if (error.code === 'WRONG_PORTAL') return { ok: false, reason: 'wrong_portal' }
    if (error.code === 'EMAIL_TAKEN') return { ok: false, reason: 'email_taken' }
    if (error.code === 'PHONE_TAKEN') return { ok: false, reason: 'phone_taken' }
    if (error.code === 'VERIFICATION_DELIVERY_FAILED') return { ok: false, reason: 'verification_delivery_failed' }
    if (error.code === 'INVALID_CREDENTIALS' || error.code === 'ACCOUNT_LOCKED') {
      return { ok: false, reason: 'invalid_credentials', attemptsLeft: error.attemptsLeft }
    }
  }
  return { ok: false, reason: 'unavailable' }
}

export async function signInCustomer(identifier: string, password: string, remember = false): Promise<AuthResult> {
  try {
    const session = await loginWithPassword({
      identifier: identifier.trim(),
      password,
      portal: 'web',
      remember,
    })
    return {
      ok: true,
      account: {
        name: session.full_name || session.user_id,
        email: session.email || identifier.trim(),
        phone: session.phone ?? undefined,
        customerId: session.user_id,
      },
    }
  } catch (error) {
    return mapFailure(error)
  }
}

export async function registerCustomer(input: {
  name: string
  email: string
  phone: string
  password: string
}): Promise<{ ok: true } | AuthFailure> {
  try {
    await registerCustomerAccount({
      name: input.name.trim(), email: input.email.trim(),
      phone: normalizePhone(input.phone), password: input.password,
    })
    return { ok: true }
  } catch (error) {
    return mapFailure(error)
  }
}

export async function requestPasswordReset(email: string): Promise<{ ok: true } | AuthFailure> {
  try {
    await requestPasswordResetApi(email.trim())
    return { ok: true }
  } catch (error) {
    return mapFailure(error)
  }
}

export async function resetPassword(
  token: string,
  password: string,
): Promise<{ ok: true; email: string } | { ok: false; reason: 'invalid_token' } | AuthFailure> {
  if (!token) return { ok: false, reason: 'invalid_token' }
  try {
    const result = await resetPasswordApi(token, password)
    return { ok: true, email: result.email }
  } catch (error) {
    if (error instanceof AuthApiError && error.code === 'INVALID_RESET_TOKEN') {
      return { ok: false, reason: 'invalid_token' }
    }
    return mapFailure(error)
  }
}

export async function loadCustomerProfile(signal?: AbortSignal): Promise<CustomerProfile | null> {
  try {
    const me = await getMyProfile(signal)
    const prefs = me.preferences ?? {}
    return {
      name: me.full_name,
      phone: me.phone ?? '',
      cuisines: Array.isArray(prefs.cuisines) ? (prefs.cuisines as string[]) : [],
      area: typeof prefs.area === 'string' ? prefs.area : 'Quận 1',
      budget: typeof prefs.budget === 'string' ? prefs.budget : '150K – 300K',
      groupSize: typeof prefs.groupSize === 'string' ? prefs.groupSize : '2 người',
    }
  } catch {
    return null
  }
}

export async function saveCustomerProfile(profile: CustomerProfile): Promise<{ ok: true } | AuthFailure> {
  try {
    await updateMyProfile({
      full_name: profile.name.trim(),
      phone: profile.phone.trim() ? normalizePhone(profile.phone) : null,
      preferences: {
        cuisines: profile.cuisines,
        area: profile.area,
        budget: profile.budget,
        groupSize: profile.groupSize,
      },
    })
    return { ok: true }
  } catch (error) {
    return mapFailure(error)
  }
}
