import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { authIcons } from '../assets/icons'
import { validateEmail } from '../auth/authValidation'
import { useLocale } from '../i18n/I18nContext'
import AuthField from './AuthField'

/** Returns an error message, or undefined when the reset link was sent. */
export type ResetRequest = (email: string) => Promise<string | undefined>

export function ForgotPasswordForm({ request, onSent, onBack }: { request: ResetRequest; onSent: (email: string) => void; onBack: () => void }) {
  const { locale } = useLocale()
  const en = locale === 'en'
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const email = String(new FormData(event.currentTarget).get('email') ?? '').trim()
    const problem = validateEmail(email, locale)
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
      <p className="auth-muted">
        {en
          ? 'Enter your registered email. DineVina will send a password reset link valid for 30 minutes.'
          : 'Nhập email đã đăng ký. DineVina sẽ gửi liên kết đặt lại mật khẩu, có hiệu lực trong 30 phút.'}
      </p>
      <AuthField label="Email" name="email" type="email" autoComplete="email" placeholder={en ? 'name@email.com' : 'ten@email.vn'} error={error} />
      <button className="auth-submit" type="submit" disabled={busy}>
        {busy ? (en ? 'Sending…' : 'Đang gửi…') : (en ? 'Send reset link' : 'Gửi liên kết đặt lại')}
      </button>
      <button className="auth-link" type="button" onClick={onBack}>
        {en ? '← Back to sign in' : '← Quay lại đăng nhập'}
      </button>
    </form>
  )
}

export function ResetLinkSent({ email, request, onBack }: { email: string; request: ResetRequest; onBack: () => void }) {
  const en = useLocale().locale === 'en'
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
      <p className="auth-muted" role="status">
        {en
          ? `Reset link sent to ${email}. If you don’t see it, check your Spam or Promotions folder.`
          : `Đã gửi liên kết đến ${email}. Nếu chưa thấy, hãy kiểm tra hộp thư Spam/Quảng cáo.`}
      </p>
      <button className="auth-submit" type="button" onClick={onBack}>
        {en ? 'Back to sign in' : 'Quay lại đăng nhập'}
      </button>
      {wait > 0
        ? <p className="auth-muted center">{en ? `Didn’t receive it? Resend in ${wait}s` : `Chưa nhận được? Gửi lại sau ${wait} giây`}</p>
        : <button className="auth-link" type="button" onClick={() => void resend()}>{en ? 'Didn’t receive it? Resend link' : 'Chưa nhận được? Gửi lại liên kết'}</button>}
    </div>
  )
}
