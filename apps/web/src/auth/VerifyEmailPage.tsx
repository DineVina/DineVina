import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { getPortalUrl, resendVerificationApi, verifyEmailApi } from '@dinevina/shared'

let cachedToken: string | null = null

function readVerificationToken(): string {
  const fromHash = new URLSearchParams(window.location.hash.slice(1)).get('token') ?? ''
  if (fromHash) {
    cachedToken = fromHash
    return fromHash
  }
  return cachedToken ?? ''
}

export default function VerifyEmailPage() {
  const [token] = useState(readVerificationToken)
  const [state, setState] = useState<'ready' | 'busy' | 'verified' | 'invalid' | 'resend' | 'resent'>(token ? 'ready' : 'resend')
  const [email, setEmail] = useState('')
  useEffect(() => {
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname)
  }, [])

  async function verify() {
    setState('busy')
    try { await verifyEmailApi(token); setState('verified') }
    catch { setState('invalid') }
  }
  async function resend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setState('busy')
    try { await resendVerificationApi(email); setState('resent') }
    catch { setState('invalid') }
  }
  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="verification-title">
        <h1 id="verification-title">Xác minh email</h1>
        {state === 'ready' && <button className="auth-submit" type="button" onClick={() => void verify()}>Xác minh email</button>}
        {state === 'busy' && <p role="status">Đang xử lý…</p>}
        {state === 'verified' && <p role="status">Email đã được xác minh. Bạn có thể đăng nhập.</p>}
        {state === 'resent' && <p role="status">Nếu tài khoản cần xác minh, email sẽ được gửi lại.</p>}
        {(state === 'resend' || state === 'invalid') && (
          <>
            {state === 'invalid' ? (
              <p role="alert">Liên kết không hợp lệ hoặc đã hết hạn.</p>
            ) : (
              <p className="auth-muted">Nhập email đã đăng ký để nhận lại liên kết xác minh.</p>
            )}
            <form onSubmit={resend}>
              <label>Email<input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
              <button type="submit">Gửi lại liên kết</button>
            </form>
          </>
        )}
        <a href="/login/user">Đăng nhập khách hàng</a>
        <a href={getPortalUrl('partner')}>Đăng nhập đối tác</a>
      </section>
    </main>
  )
}
