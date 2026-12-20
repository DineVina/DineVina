import { apiFetch } from './client'

export type AuthActorRole = 'customer' | 'partner_staff' | 'administrator'

export type UserPreferences = {
  cuisines?: string[]
  area?: string
  budget?: string
  groupSize?: string
  [key: string]: unknown
}

export type AuthSession = {
  user_id: string
  role: AuthActorRole
  owned_venue_ids: string[]
  email?: string | null
  full_name?: string | null
  phone?: string | null
  preferences?: UserPreferences
  access_token?: string
  expires_at?: string
}

export type UserProfile = {
  id: string
  email: string
  full_name: string
  phone: string | null
  role: AuthActorRole
  owned_venue_ids: string[]
  preferences: UserPreferences
  created_at: string
  updated_at: string
}

export type AuthErrorPayload = {
  code?: string
  message?: string
  attempts_left?: number
  email?: string
  role?: string
}

export class AuthApiError extends Error {
  status: number
  code?: string
  attemptsLeft?: number
  email?: string
  role?: string

  constructor(status: number, detail?: AuthErrorPayload) {
    super(detail?.message || `Yêu cầu xác thực thất bại (${status}).`)
    this.name = 'AuthApiError'
    this.status = status
    this.code = detail?.code
    this.attemptsLeft = detail?.attempts_left
    this.email = detail?.email
    this.role = detail?.role
  }
}

const TOKEN_STORAGE_KEY = 'dinevina:access-token'

export function getStoredAccessToken(): string | null {
  try {
    return window.sessionStorage.getItem(TOKEN_STORAGE_KEY)
  } catch {
    return null
  }
}

export function setStoredAccessToken(token: string): void {
  try {
    window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token)
  } catch {
    // Ignore storage unavailability in restricted browser contexts.
  }
}

export function clearStoredAccessToken(): void {
  try {
    window.sessionStorage.removeItem(TOKEN_STORAGE_KEY)
  } catch {
    // Ignore storage unavailability.
  }
}

export function buildBearerHeader(): Record<string, string> {
  const token = getStoredAccessToken()
  return token ? { Authorization: `Bearer ${token}` } : {}
}

async function readAuthError(response: Response): Promise<AuthApiError> {
  const body = (await response.json().catch(() => null)) as { detail?: AuthErrorPayload | string } | null
  const detail =
    typeof body?.detail === 'string'
      ? { message: body.detail }
      : body?.detail ?? undefined
  return new AuthApiError(response.status, detail)
}

export async function loginWithPassword(payload: {
  identifier: string
  password: string
  portal?: 'web' | 'partner' | 'admin'
  remember?: boolean
}): Promise<AuthSession> {
  const response = await apiFetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!response.ok) throw await readAuthError(response)
  const session = (await response.json()) as AuthSession
  if (session.access_token) setStoredAccessToken(session.access_token)
  return session
}

export async function registerCustomerAccount(payload: {
  name: string
  email: string
  phone: string
  password: string
}): Promise<{ status: string; email: string }> {
  const response = await apiFetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!response.ok) throw await readAuthError(response)
  return (await response.json()) as { status: string; email: string }
}

export async function registerPartnerAccount(payload: {
  venue_name: string
  contact_name: string
  phone: string
  email: string
  password: string
}): Promise<{ status: string; user_id: string; email: string; venue_id: string }> {
  const response = await apiFetch('/api/auth/partner/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!response.ok) throw await readAuthError(response)
  return (await response.json()) as { status: string; user_id: string; email: string; venue_id: string }
}

export async function requestPasswordResetApi(email: string): Promise<void> {
  const response = await apiFetch('/api/auth/forgot-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  })
  if (!response.ok) throw await readAuthError(response)
}

export async function resetPasswordApi(token: string, password: string): Promise<{ status: string; email: string }> {
  const response = await apiFetch('/api/auth/reset-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, password }),
  })
  if (!response.ok) throw await readAuthError(response)
  return (await response.json()) as { status: string; email: string }
}

export async function getAuthSession(signal?: AbortSignal): Promise<AuthSession | null> {
  const response = await apiFetch('/api/auth/session', {
    headers: buildBearerHeader(),
    signal,
    cache: 'no-store',
  })
  if (!response.ok) return null
  return (await response.json()) as AuthSession
}

export async function getMyProfile(signal?: AbortSignal): Promise<UserProfile> {
  const response = await apiFetch('/api/me', {
    headers: buildBearerHeader(),
    signal,
    cache: 'no-store',
  })
  if (!response.ok) throw await readAuthError(response)
  return (await response.json()) as UserProfile
}

export async function updateMyProfile(payload: {
  full_name: string
  phone?: string | null
  preferences?: UserPreferences
}): Promise<UserProfile> {
  const response = await apiFetch('/api/me', {
    method: 'PUT',
    headers: { ...buildBearerHeader(), 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!response.ok) throw await readAuthError(response)
  return (await response.json()) as UserProfile
}

export async function clearAuthSession(): Promise<void> {
  clearStoredAccessToken()
  try {
    await apiFetch('/api/auth/session', { method: 'DELETE' })
  } catch {
    // Best-effort cookie revocation.
  }
}


export async function verifyEmailApi(token: string): Promise<void> {
  const response = await apiFetch('/api/auth/verify-email', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }),
  })
  if (!response.ok) throw await readAuthError(response)
}

export async function resendVerificationApi(email: string): Promise<void> {
  const response = await apiFetch('/api/auth/resend-verification', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }),
  })
  if (!response.ok) throw await readAuthError(response)
}
