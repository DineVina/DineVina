import { apiFetch } from './client'

export type AuthActorRole = 'customer' | 'partner_staff' | 'administrator'

export type AuthSession = {
  user_id: string
  role: AuthActorRole
  owned_venue_ids: string[]
  access_token?: string
  expires_at?: string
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

export async function createAuthSession(payload: {
  user_id: string
  role: AuthActorRole
  venue_ids?: string[]
}): Promise<AuthSession> {
  const response = await apiFetch('/api/auth/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { detail?: { message?: string } } | null
    throw new Error(body?.detail?.message || `Không thể tạo phiên đăng nhập (${response.status}).`)
  }
  const session = (await response.json()) as AuthSession
  if (session.access_token) {
    setStoredAccessToken(session.access_token)
  }
  return session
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

export async function clearAuthSession(): Promise<void> {
  clearStoredAccessToken()
  try {
    await apiFetch('/api/auth/session', { method: 'DELETE' })
  } catch {
    // Best-effort cookie revocation.
  }
}
