import { useState } from 'react'
import type { FormEvent } from 'react'
import { RESET_TOKEN_TTL_MINUTES, AuthField, AuthSplitLayout, authIcons, getPortalUrl, hasErrors, validateEmailOrPhone, validatePasswordPresent } from '@dinevina/shared'
import type { FieldErrors } from '@dinevina/shared'
import { customerBrand } from './customerBrand'
import { ForgotForm, RegisterForm, ResetSent } from './PassportForms'
import { signInCustomer } from './customerAuth'

type View = 'login' | 'register' | 'forgot' | 'sent'


const HEADINGS: Record<Exclude<View, 'login'>, [string, string]> = {
  register: ['Tạo tài khoản', 'Đặt bàn nhanh hơn với thông tin đã lưu.'],
  forgot: ['Quên mật khẩu?', 'Nhận liên kết đặt lại mật khẩu qua email.'],
  sent: ['Kiểm tra email của bạn', `Liên kết đặt lại mật khẩu có hiệu lực trong ${RESET_TOKEN_TTL_MINUTES} phút.`],
}

const goHome = () => window.location.assign('/')

function LoginCard({ onRegister, onForgot }: { onRegister: () => void; onForgot: () => void }) {
  const [errors, setErrors] = useState<FieldErrors<'identifier' | 'password'>>({})
  const [wrongPortal, setWrongPortal] = useState(false)
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const identifier = String(form.get('identifier') ?? '')
    const password = String(form.get('password') ?? '')
    const next = { identifier: validateEmailOrPhone(identifier), password: validatePasswordPresent(password) }
    setErrors(next)
    setWrongPortal(false)
    if (hasErrors(next) || busy) return
    setBusy(true)
    const result = await signInCustomer(identifier, password, form.get('remember') === 'on')
    setBusy(false)
    if (result.ok) return goHome()
    if (result.reason === 'wrong_portal') return setWrongPortal(true)
    setErrors({ password: 'Email/số điện thoại hoặc mật khẩu chưa đúng.' })
  }

  return (
    <form className="auth-card" onSubmit={submit} noValidate>
      <div className="auth-card-head">
        <h2>Đăng nhập</h2>
        <p className="auth-muted">Chào mừng trở lại DineVina.</p>
      </div>
      {wrongPortal && (
        <div className="auth-alert" role="alert">
          <strong>Đây là tài khoản đối tác</strong>
          <p>Cổng này chỉ dành cho thực khách. Hãy đăng nhập tài khoản nhà hàng tại cổng Đối tác.</p>
          <a href={getPortalUrl('partner')}>Đến cổng Đối tác →</a>
        </div>
      )}
      <AuthField label="Email hoặc số điện thoại" name="identifier" autoComplete="username" placeholder="ten@email.vn" error={errors.identifier} />
      <AuthField label="Mật khẩu" name="password" type="password" autoComplete="current-password" error={errors.password} />
      <div className="auth-row">
        <label className="auth-check"><input type="checkbox" name="remember" defaultChecked /> Ghi nhớ đăng nhập</label>
        <button className="auth-link" type="button" onClick={onForgot}>Quên mật khẩu?</button>
      </div>
      <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Đang đăng nhập…' : 'Đăng nhập'}</button>
      <a className="auth-link" href="/xac-minh-email">Gửi lại email xác minh</a>
      <div className="auth-divider">hoặc</div>
      <button className="auth-secondary" type="button" onClick={goHome}>Tiếp tục khám phá không cần đăng nhập</button>
      <p className="auth-switch">Chưa có tài khoản?<button type="button" onClick={onRegister}>Đăng ký</button></p>
      <div className="auth-partner-hint">
        <img src={authIcons.store} alt="" width={16} height={16} />
        <span>Bạn là nhà hàng?</span>
        <a href={getPortalUrl('partner')}>Đăng nhập cổng đối tác</a>
      </div>
    </form>
  )
}

export default function CustomerLoginPage() {
  const [view, setView] = useState<View>('login')
  const [sentTo, setSentTo] = useState('')
  const back = () => setView('login')

  return (
    <AuthSplitLayout {...customerBrand('/login/user')}>
        {view === 'login' ? (
          <LoginCard onRegister={() => setView('register')} onForgot={() => setView('forgot')} />
        ) : (
          <section className="auth-card" aria-label={HEADINGS[view][0]}>
            <div className="auth-card-head">
              <h2>{HEADINGS[view][0]}</h2>
              <p className="auth-muted">{HEADINGS[view][1]}</p>
            </div>
            {view === 'register' && <RegisterForm />}
            {view === 'forgot' && <ForgotForm onBack={back} onSent={(email) => { setSentTo(email); setView('sent') }} />}
            {view === 'sent' && <ResetSent email={sentTo} onBack={back} />}
            {view === 'register' && <p className="auth-switch">Đã có tài khoản?<button type="button" onClick={back}>Đăng nhập</button></p>}
          </section>
        )}
    </AuthSplitLayout>
  )
}
