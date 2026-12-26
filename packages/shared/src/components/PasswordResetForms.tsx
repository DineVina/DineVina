import { RESET_TOKEN_TTL_MINUTES } from '../constants'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { authIcons } from '../assets/icons'
import { validateEmail } from '../auth/authValidation'
import AuthField from './AuthField'

/** Returns an error message, or undefined when the reset request was accepted. */
export type ResetRequest = (email: string) => Promise<string | undefined>

export function ForgotPasswordForm({ request, onSent, onBack }: { request: ResetRequest; onSent: (email: string) => void; onBack: () => void }) {
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const email = String(new FormData(event.currentTarget).get('email') ?? '').trim()
    const problem = validateEmail(email)
    setError(problem)
    if (problem || busy) return
    setBusy(true)
    const failure = await request(email)
    setBusy(false)
    if (failure) setError(failure)
    else onSent(email)
  }

  return (
    <form className="passport-body" onSubmit={submit} noValidate>
      <p className="auth-muted">Nhập email đã đăng ký. DineVina sẽ gửi liên kết đặt lại mật khẩu, có hiệu lực trong {RESET_TOKEN_TTL_MINUTES} phút.</p>
      <AuthField label="Email" name="email" type="email" autoComplete="email" placeholder="ten@email.vn" error={error} />
      <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Đang gửi…' : 'Gửi liên kết đặt lại'}</button>
      <button className="auth-link" type="button" onClick={onBack}>← Quay lại đăng nhập</button>
    </form>
  )
}

export function ResetLinkSent({ email, request, onBack, verificationHref }: {
  email: string
  request: ResetRequest
  onBack: () => void
  verificationHref: string
}) {
  const [wait, setWait] = useState(60)

  useEffect(() => {
    if (wait <= 0) return
    const timer = window.setTimeout(() => setWait((seconds) => seconds - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [wait])

  const resend = async () => {
    await request(email)
    setWait(60)
  }

  return (
    <div className="passport-body">
      <span className="passport-sent-icon" aria-hidden="true"><img src={authIcons.circleCheck} alt="" width={26} height={26} /></span>
      <p className="auth-muted" role="status">Nếu email đã đăng ký, bạn sẽ nhận được liên kết đặt lại mật khẩu. Tài khoản chưa xác minh sẽ nhận liên kết xác minh trước. Hãy kiểm tra cả mục Spam/Quảng cáo.</p>
      <p className="auth-muted">Xác minh xong, hãy bấm Quên mật khẩu lại. Chưa nhận được thư xác minh? <a className="auth-link" href={verificationHref}>Gửi lại email xác minh</a></p>
      <button className="auth-submit" type="button" onClick={onBack}>Quay lại đăng nhập</button>
      {wait > 0
        ? <p className="auth-muted center">Chưa nhận được? Gửi lại sau {wait} giây</p>
        : <button className="auth-link" type="button" onClick={() => void resend()}>Chưa nhận được? Gửi lại liên kết</button>}
    </div>
  )
}
