import { createAuthSession } from '@dinevina/shared'

// Integration seam for F1 (#103) in the Admin Console. Keeps the existing demo
// session (role administrator) until the backend replaces the body with the
// real /api/auth/* call. Any failure, including a customer or partner account,
// must map to 'rejected' so the UI never reveals which part was wrong.

export type AdminSession = { userId: string; displayName: string }

export async function signInAdmin(email: string, password: string): Promise<{ ok: true; session: AdminSession } | { ok: false; reason: 'rejected' | 'unavailable' }> {
  void password
  const userId = email.trim().split('@')[0] || 'admin'
  try {
    const created = await createAuthSession({ user_id: userId, role: 'administrator' })
    return { ok: true, session: { userId: created.user_id, displayName: userId } }
  } catch {
    return { ok: false, reason: 'unavailable' }
  }
}
