import { AuthApiError, loginWithPassword } from '@dinevina/shared'

export type AdminSession = { userId: string; displayName: string }

export async function signInAdmin(
  email: string,
  password: string,
): Promise<{ ok: true; session: AdminSession } | { ok: false; reason: 'rejected' | 'unavailable' }> {
  try {
    const session = await loginWithPassword({
      identifier: email.trim(),
      password,
      portal: 'admin',
    })
    return {
      ok: true,
      session: {
        userId: session.user_id,
        displayName: session.full_name || session.user_id,
      },
    }
  } catch (error) {
    if (error instanceof AuthApiError && error.status >= 400 && error.status < 500) {
      return { ok: false, reason: 'rejected' }
    }
    return { ok: false, reason: 'unavailable' }
  }
}
