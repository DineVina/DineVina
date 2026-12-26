import { useState } from 'react'
import type { FormEvent } from 'react'
import {
  RESET_TOKEN_TTL_MINUTES,
  AuthBanner,
  AuthField,
  AuthSplitLayout,
  ResetLinkSent,
  authIcons,
  hasErrors,
  validateEmail,
  validateNewPassword,
  validatePasswordConfirm,
} from '@dinevina/shared'
import type { FieldErrors } from '@dinevina/shared'
import { customerBrand } from './customerBrand'
import { requestPasswordReset, resetPassword } from './customerAuth'

// Opened from the e-mailed link: /dat-lai-mat-khau?token=… (Figma section C6).
type View = 'form' | 'done' | 'expired' | 'sent'

const goToLogin = () => window.location.assign('/login/user')

const requestReset = async (email: string) => {
  const result = await requestPasswordReset(email)
  return result.ok ? undefined : 'Hệ thống đang bận, vui lòng thử lại sau ít phút.'
}

function NewPasswordForm({ token, onDone, onExpired }: { token: string; onDone: (email: string) => void; onExpired: () => void }) {
  const [errors, setErrors] = useState<FieldErrors<'password' | 'confirm'>>({})
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const password = String(form.get('password') ?? '')
    const next = { password: validateNewPassword(password), confirm: validatePasswordConfirm(password, String(form.get('confirm') ?? '')) }
    setErrors(next)
    setFailure('')
    if (hasErrors(next) || busy) return
    setBusy(true)
    const result = await resetPassword(token, password)
    setBusy(false)
    if (result.ok) return onDone(result.email)
    if (result.reason === 'invalid_token') return onExpired()
    setFailure('Chưa lưu được mật khẩu mới. Thông tin bạn nhập vẫn được giữ nguyên, hãy thử lại.')
  }

  return (
    <form className="auth-card" onSubmit={submit} noValidate>
      <div className="auth-card-head">
        <h2>Đặt mật khẩu mới</h2>
        <p className="auth-muted">Tạo mật khẩu mới cho tài khoản DineVina của bạn. Liên kết có hiệu lực trong {RESET_TOKEN_TTL_MINUTES} phút và chỉ dùng được một lần.</p>
      </div>
      {failure && <AuthBanner tone="error" title="Không thể lưu mật khẩu">{failure}</AuthBanner>}
      <AuthField label="Mật khẩu mới" name="password" type="password" autoComplete="new-password" helper="Tối thiểu 8 ký tự, gồm chữ và số" error={errors.password} />
      <AuthField label="Nhập lại mật khẩu mới" name="confirm" type="password" autoComplete="new-password" error={errors.confirm} />
      <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu mật khẩu mới'}</button>
      <button className="auth-secondary" type="button" onClick={goToLogin}>Quay lại đăng nhập</button>
    </form>
  )
}

function ExpiredLink({ onSent }: { onSent: (email: string) => void }) {
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const email = String(new FormData(event.currentTarget).get('email') ?? '').trim()
    const problem = validateEmail(email)
    setError(problem)
    if (problem || busy) return
    setBusy(true)
    const failure = await requestReset(email)
    setBusy(false)
    if (failure) setError(failure)
    else onSent(email)
  }

  return (
    <form className="auth-card" onSubmit={submit} noValidate>
      <div className="auth-card-head">
        <h2>Liên kết đã hết hạn</h2>
        <p className="auth-muted">Liên kết đặt lại mật khẩu chỉ dùng được một lần và có hiệu lực trong {RESET_TOKEN_TTL_MINUTES} phút.</p>
      </div>
      <AuthBanner tone="error" title="Không thể đặt lại mật khẩu">
        Liên kết này đã hết hạn hoặc đã được dùng. Nhập email để nhận liên kết mới.
      </AuthBanner>
      <AuthField label="Email" name="email" type="email" autoComplete="email" placeholder="ten@email.vn" error={error} />
      <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Đang gửi…' : 'Gửi lại liên kết'}</button>
      <button className="auth-secondary" type="button" onClick={goToLogin}>Quay lại đăng nhập</button>
    </form>
  )
}

export default function ResetPasswordPage() {
  const token = new URLSearchParams(window.location.search).get('token')?.trim() ?? ''
  const [view, setView] = useState<View>(token ? 'form' : 'expired')
  const [email, setEmail] = useState('')

  return (
    <AuthSplitLayout {...customerBrand('/dat-lai-mat-khau')}>
      {view === 'form' && (
        <NewPasswordForm token={token} onExpired={() => setView('expired')} onDone={(account) => { setEmail(account); setView('done') }} />
      )}
      {view === 'done' && (
        <section className="auth-card auth-success" aria-labelledby="reset-done">
          <span className="auth-success-icon" aria-hidden="true"><img src={authIcons.checkSuccess} alt="" width={32} height={32} /></span>
          <h2 id="reset-done">Đã đổi mật khẩu</h2>
          <p className="auth-muted" role="status">Mật khẩu của {email} đã được cập nhật. Vì an toàn, các phiên đăng nhập khác đã được đăng xuất.</p>
          <button className="auth-submit" type="button" onClick={goToLogin}>Đăng nhập với mật khẩu mới</button>
        </section>
      )}
      {view === 'expired' && <ExpiredLink onSent={(sentTo) => { setEmail(sentTo); setView('sent') }} />}
      {view === 'sent' && (
        <section className="auth-card" aria-label="Kiểm tra email của bạn">
          <div className="auth-card-head"><h2>Kiểm tra email của bạn</h2></div>
          <ResetLinkSent email={email} request={requestReset} onBack={goToLogin} verificationHref="/xac-minh-email" />
        </section>
      )}
    </AuthSplitLayout>
  )
}
