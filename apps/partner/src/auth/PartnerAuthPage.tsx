import { useState } from 'react'
import type { FormEvent } from 'react'
import {
  RESERVATION_RESPONSE_MINUTES,
  AuthBanner,
  AuthField,
  AuthSplitLayout,
  ForgotPasswordForm,
  NewPasswordFields,
  ResetLinkSent,
  authIcons,
  getPortalUrl,
  hasErrors,
  validateEmail,
  validateEmailOrPhone,
  validateName,
  validatePasswordConfirm,
  validatePasswordPresent,
  validatePhone,
  validateRequired,
  validateStrongPassword,
} from '@dinevina/shared'
import type { AuthPerk, FieldErrors } from '@dinevina/shared'
import { registerPartner, requestPartnerPasswordReset, signInPartner } from './partnerAuth'
import type { PartnerSession } from './partnerAuth'

type View = 'signin' | 'register' | 'done' | 'forgot' | 'sent'

const PERKS: AuthPerk[] = [
  { icon: authIcons.clock, iconSize: 16, text: `Xác nhận yêu cầu trong cửa sổ ${RESERVATION_RESPONSE_MINUTES} phút` },
  { icon: authIcons.calendarRange, iconSize: 16, text: 'Tự động kiểm tra sức chứa theo khung giờ' },
  { icon: authIcons.partyPopperSmall, iconSize: 16, text: 'Nhận yêu cầu tiệc và gửi đề xuất có phiên bản' },
  { glyph: '%', text: 'Đăng ưu đãi sau khi DineVina kiểm duyệt' },
]

const field = (form: FormData, key: string) => String(form.get(key) ?? '')

function SignInCard({ onSignedIn, onRegister, onForgot }: { onSignedIn: (s: PartnerSession) => void; onRegister: () => void; onForgot: () => void }) {
  const [errors, setErrors] = useState<FieldErrors<'identifier' | 'password'>>({})
  const [wrongPortal, setWrongPortal] = useState<{ email: string; role?: string } | null>(null)
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const next = { identifier: validateEmailOrPhone(field(form, 'identifier')), password: validatePasswordPresent(field(form, 'password')) }
    setErrors(next)
    setWrongPortal(null)
    setFailure('')
    if (hasErrors(next) || busy) return
    setBusy(true)
    const result = await signInPartner(field(form, 'identifier'), field(form, 'password'), form.get('remember') === 'on')
    setBusy(false)
    if (result.ok) return onSignedIn(result.session)
    if (result.reason === 'wrong_portal') return setWrongPortal({ email: result.email, role: result.role })
    if (result.reason === 'invalid_credentials') return setErrors({ password: 'Email/số điện thoại hoặc mật khẩu chưa đúng.' })
    setFailure('Không thể kết nối hệ thống đăng nhập, vui lòng thử lại sau ít phút.')
  }

  return (
    <form className="auth-card" onSubmit={submit} noValidate>
      <div className="auth-card-head">
        <h2>Đăng nhập cổng đối tác</h2>
        <p className="auth-muted">Hệ thống chỉ mở chức năng và dữ liệu thuộc vai trò của bạn.</p>
      </div>
      {wrongPortal?.role === 'customer' && (
        <AuthBanner tone="info" title="Đây là tài khoản khách hàng" action={<a href={`${getPortalUrl('web')}/login/user`}>Đến /login/user</a>}>
          {wrongPortal.email} có vai trò khách hàng nên không vào được cổng đối tác. Bạn có thể đăng nhập ở trang khách, hoặc đăng ký tài khoản đối tác.
        </AuthBanner>
      )}
      {wrongPortal?.role === 'administrator' && (
        <AuthBanner tone="info" title="Đây là tài khoản quản trị" action={<a href={`${getPortalUrl('admin')}/login/admin`}>Đến cổng quản trị</a>}>
          {wrongPortal.email} có vai trò quản trị nên không vào được cổng đối tác. Bạn có thể đăng nhập ở cổng quản trị.
        </AuthBanner>
      )}
      {wrongPortal && wrongPortal.role !== 'customer' && wrongPortal.role !== 'administrator' && (
        <AuthBanner tone="info" title="Tài khoản không thuộc cổng đối tác">
          Tài khoản này không có quyền đăng nhập vào cổng đối tác. Vui lòng sử dụng cổng phù hợp với tài khoản của bạn.
        </AuthBanner>
      )}
      {failure && <AuthBanner tone="error" title="Không thể đăng nhập">{failure}</AuthBanner>}
      <AuthField label="Email hoặc số điện thoại" name="identifier" autoComplete="username" placeholder="ten@nhahang.vn" error={errors.identifier} />
      <AuthField label="Mật khẩu" name="password" type="password" autoComplete="current-password" error={errors.password} />
      <div className="auth-row">
        <label className="auth-check"><input type="checkbox" name="remember" defaultChecked /> Ghi nhớ đăng nhập</label>
        <button className="auth-link" type="button" onClick={onForgot}>Quên mật khẩu?</button>
      </div>
      <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Đang đăng nhập…' : 'Đăng nhập'}</button>
      <a className="auth-link" href={`${getPortalUrl('web')}/xac-minh-email`}>Gửi lại email xác minh</a>
      <p className="auth-switch is-left">Chưa có tài khoản đối tác?<button type="button" onClick={onRegister}>Đăng ký ngay</button></p>
    </form>
  )
}

type RegisterKey = 'venueName' | 'contactName' | 'phone' | 'email' | 'password' | 'confirm' | 'consent'

function RegisterCard({ onDone, onSignIn }: { onDone: (contactName: string) => void; onSignIn: () => void }) {
  const [errors, setErrors] = useState<FieldErrors<RegisterKey>>({})
  const [failure, setFailure] = useState<{ title: string; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const next: FieldErrors<RegisterKey> = {
      venueName: validateRequired(field(form, 'venueName'), 'tên nhà hàng'),
      contactName: validateName(field(form, 'contactName')),
      phone: validatePhone(field(form, 'phone')),
      email: validateEmail(field(form, 'email')),
      password: validateStrongPassword(field(form, 'password')),
      confirm: validatePasswordConfirm(field(form, 'password'), field(form, 'confirm')),
      consent: form.get('consent') === 'on' ? undefined : 'Cần xác nhận bạn được chủ nhà hàng ủy quyền.',
    }
    setErrors(next)
    setFailure(null)
    if (hasErrors(next) || busy) return
    setBusy(true)
    const result = await registerPartner({
      venueName: field(form, 'venueName'),
      contactName: field(form, 'contactName'),
      phone: field(form, 'phone'),
      email: field(form, 'email'),
      password: field(form, 'password'),
    })
    setBusy(false)
    if (result.ok) return onDone(field(form, 'contactName').trim())
    if (result.reason === 'email_taken') {
      setErrors({ email: 'Email này đã có tài khoản. Hãy đăng nhập hoặc dùng email doanh nghiệp khác.' })
    } else if (result.reason === 'phone_taken') {
      setErrors({ phone: 'Số điện thoại này đã có tài khoản. Hãy đăng nhập hoặc dùng SĐT khác.' })
    } else if (result.reason === 'verification_delivery_failed') {
      setFailure({ title: 'Không gửi được email xác minh', text: 'Không gửi được email xác minh. Tài khoản chưa được tạo; thông tin bạn nhập vẫn được giữ nguyên, hãy thử lại sau ít phút.' })
    } else {
      setFailure({ title: 'Chưa tạo được tài khoản', text: 'Hệ thống lưu trữ tạm thời không phản hồi. Thông tin bạn nhập vẫn được giữ nguyên, hãy thử lại.' })
    }
  }

  return (
    <form className="auth-card" onSubmit={submit} noValidate>
      <div className="auth-card-head">
        <h2>Đăng ký tài khoản đối tác</h2>
        <p className="auth-muted">Dành cho chủ nhà hàng hoặc nhân sự được chủ nhà hàng ủy quyền.</p>
      </div>
      {failure && <AuthBanner tone="error" title={failure.title}>{failure.text}</AuthBanner>}
      <AuthField label="Tên nhà hàng *" name="venueName" placeholder="Bếp Nhà Sài Gòn" error={errors.venueName} />
      <AuthField label="Họ tên nhân sự được ủy quyền *" name="contactName" autoComplete="name" placeholder="Trần Thị Lan" error={errors.contactName} />
      <div className="auth-grid-2">
        <AuthField label="SĐT doanh nghiệp *" name="phone" type="tel" autoComplete="tel" placeholder="0909 123 456" error={errors.phone} />
        <AuthField label="Email doanh nghiệp *" name="email" type="email" autoComplete="email" placeholder="ten@nhahang.vn" error={errors.email} />
      </div>
      <NewPasswordFields
        required
        helper="Tối thiểu 8 ký tự, gồm chữ hoa, chữ thường và số."
        passwordError={errors.password}
        confirmError={errors.confirm}
        onEdit={() => setErrors((current) => ({ ...current, confirm: undefined }))}
      />
      <div className={`auth-field${errors.consent ? ' has-error' : ''}`}>
        <label className="auth-check is-top">
          <input type="checkbox" name="consent" aria-invalid={errors.consent ? true : undefined} />
          Tôi xác nhận được chủ nhà hàng ủy quyền tạo tài khoản đối tác cho nhà hàng này.
        </label>
        {errors.consent && <p className="auth-field-note" role="alert">{errors.consent}</p>}
      </div>
      <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Đang tạo tài khoản…' : 'Tạo tài khoản đối tác'}</button>
      <div className="auth-row">
        <button className="auth-ghost" type="button" onClick={onSignIn}>Hủy</button>
        <button className="auth-link" type="button" onClick={onSignIn}>Đã có tài khoản? Đăng nhập</button>
      </div>
    </form>
  )
}

function RegisteredCard({ contactName, onSignIn }: { contactName: string; onSignIn: () => void }) {
  return (
    <section className="auth-card auth-success" aria-labelledby="partner-ready">
      <span className="auth-success-icon" aria-hidden="true"><img src={authIcons.checkSuccess} alt="" width={32} height={32} /></span>
      <h2 id="partner-ready">Kiểm tra email của bạn</h2>
      <p className="auth-muted">{contactName}, hãy mở liên kết xác minh trong email trước khi đăng nhập và gửi hồ sơ nhà hàng.</p>
      <a href={`${getPortalUrl('web')}/xac-minh-email`}>Gửi lại liên kết xác minh</a>
      <ol className="auth-steps">
        <li><span>1. Tạo tài khoản</span><span className="step-badge is-done">Hoàn tất</span></li>
        <li><span>2. Gửi hồ sơ nhà hàng</span><span className="step-badge is-next">Tiếp theo</span></li>
        <li><span>3. DineVina duyệt hồ sơ</span><span className="step-badge is-wait">Chờ</span></li>
        <li><span>4. Bắt đầu nhận đặt bàn</span><span className="step-badge is-wait">Chờ</span></li>
      </ol>
      <button className="auth-submit" type="button" onClick={onSignIn}>Đăng nhập để tiếp tục</button>
    </section>
  )
}

export default function PartnerAuthPage({ onSignedIn }: { onSignedIn: (session: PartnerSession) => void }) {
  const [view, setView] = useState<View>('signin')
  const [contactName, setContactName] = useState('')
  const [sentTo, setSentTo] = useState('')
  const signIn = () => setView('signin')

  return (
    <AuthSplitLayout
      overline="DineVina cho nhà hàng"
      title="Nhận đặt bàn chuẩn chỉnh."
      emphasis="Phục vụ đúng gu khách."
      description="Một cổng duy nhất để nhận yêu cầu đặt bàn, trả lời yêu cầu tiệc, cập nhật thực đơn, lịch mở cửa và ưu đãi của nhà hàng."
      perks={PERKS}
      footer={{ kind: 'tagline', text: 'Ăn ngon gần bạn, trọn vị Việt Nam.' }}
    >
      {view === 'signin' && <SignInCard onSignedIn={onSignedIn} onRegister={() => setView('register')} onForgot={() => setView('forgot')} />}
      {view === 'register' && <RegisterCard onSignIn={signIn} onDone={(name) => { setContactName(name); setView('done') }} />}
      {view === 'done' && <RegisteredCard contactName={contactName} onSignIn={signIn} />}
      {(view === 'forgot' || view === 'sent') && (
        <section className="auth-card" aria-label="Quên mật khẩu">
          <div className="auth-card-head">
            <h2>{view === 'forgot' ? 'Quên mật khẩu?' : 'Kiểm tra email của bạn'}</h2>
          </div>
          {view === 'forgot'
            ? <ForgotPasswordForm request={requestPartnerPasswordReset} onBack={signIn} onSent={(email) => { setSentTo(email); setView('sent') }} />
            : <ResetLinkSent email={sentTo} request={requestPartnerPasswordReset} onBack={signIn} verificationHref={`${getPortalUrl('web')}/xac-minh-email`} />}
        </section>
      )}
    </AuthSplitLayout>
  )
}
