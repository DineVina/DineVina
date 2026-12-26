import { useState } from 'react'
import type { FormEvent } from 'react'
import {
  AuthField,
  ForgotPasswordForm,
  NewPasswordFields,
  ResetLinkSent,
  getPortalUrl,
  hasErrors,
  validateEmail,
  validateName,
  validateNewPassword,
  validatePasswordConfirm,
  validatePasswordPresent,
  validatePhone,
} from '@dinevina/shared'
import type { FieldErrors } from '@dinevina/shared'
import { registerCustomer, requestPasswordReset, signInCustomer } from './customerAuth'
import type { AuthFailure, CustomerAccount } from './customerAuth'

const value = (form: FormData, key: string) => String(form.get(key) ?? '')

function WrongPortalAlert() {
  return (
    <div className="auth-alert" role="alert">
      <strong>Đây là tài khoản đối tác</strong>
      <p>Cổng này chỉ dành cho thực khách. Hãy đăng nhập tài khoản nhà hàng tại cổng Đối tác.</p>
      <a href={getPortalUrl('partner')}>Đến cổng Đối tác →</a>
    </div>
  )
}

function failureMessage(failure: AuthFailure): string {
  if (failure.reason === 'invalid_credentials') {
    const left = failure.attemptsLeft
    return left === undefined
      ? 'Email hoặc mật khẩu chưa đúng.'
      : `Email hoặc mật khẩu chưa đúng. Bạn còn ${left} lần thử trước khi bị khóa 15 phút.`
  }
  if (failure.reason === 'email_taken') return 'Email này đã có tài khoản. Hãy đăng nhập hoặc dùng email khác.'
  if (failure.reason === 'phone_taken') return 'Số điện thoại này đã có tài khoản. Hãy đăng nhập hoặc dùng số khác.'
  if (failure.reason === 'verification_delivery_failed') return 'Không gửi được email xác minh. Vui lòng thử lại sau ít phút.'
  return 'Hệ thống đang bận, vui lòng thử lại sau ít phút.'
}

export function LoginForm({ onSuccess, onForgot }: { onSuccess: (account: CustomerAccount) => void; onForgot: () => void }) {
  const [errors, setErrors] = useState<FieldErrors<'email' | 'password'>>({})
  const [wrongPortal, setWrongPortal] = useState(false)
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const next = { email: validateEmail(value(form, 'email')), password: validatePasswordPresent(value(form, 'password')) }
    setErrors(next)
    setWrongPortal(false)
    if (hasErrors(next) || busy) return
    setBusy(true)
    const result = await signInCustomer(value(form, 'email'), value(form, 'password'))
    setBusy(false)
    if (result.ok) return onSuccess(result.account)
    if (result.reason === 'wrong_portal') return setWrongPortal(true)
    setErrors({ password: failureMessage(result) })
  }

  return (
    <form className="passport-body" onSubmit={submit} noValidate>
      {wrongPortal && <WrongPortalAlert />}
      <AuthField label="Email" name="email" type="email" autoComplete="email" placeholder="ten@email.vn" error={errors.email} />
      <AuthField label="Mật khẩu" name="password" type="password" autoComplete="current-password" error={errors.password} />
      <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Đang đăng nhập…' : 'Đăng nhập'}</button>
      <button className="auth-link" type="button" onClick={onForgot}>Quên mật khẩu? Nhận liên kết qua email</button>
      <a className="auth-link" href="/xac-minh-email">Gửi lại email xác minh</a>
      {!wrongPortal && <a className="auth-link" href={getPortalUrl('partner')}>Bạn là nhà hàng đối tác? Vào cổng Đối tác →</a>}
    </form>
  )
}

type RegisterKey = 'name' | 'email' | 'phone' | 'password' | 'confirm'

export function RegisterForm() {
  const [errors, setErrors] = useState<FieldErrors<RegisterKey>>({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const password = value(form, 'password')
    const next: FieldErrors<RegisterKey> = {
      name: validateName(value(form, 'name')),
      email: validateEmail(value(form, 'email')),
      phone: validatePhone(value(form, 'phone')),
      password: validateNewPassword(password),
      confirm: validatePasswordConfirm(password, value(form, 'confirm')),
    }
    setErrors(next)
    setFormError('')
    if (hasErrors(next) || busy) return
    setBusy(true)
    const result = await registerCustomer({ name: value(form, 'name'), email: value(form, 'email'), phone: value(form, 'phone'), password })
    setBusy(false)
    if (result.ok) return setSent(true)
    if (result.reason === 'email_taken') return setErrors({ email: failureMessage(result) })
    if (result.reason === 'phone_taken') return setErrors({ phone: failureMessage(result) })
    setFormError(failureMessage(result))
  }

  if (sent) {
    return (
      <div className="passport-body" role="status">
        <p className="auth-muted">Hãy kiểm tra email và mở liên kết xác minh trước khi đăng nhập.</p>
        <a className="auth-link" href="/xac-minh-email">Gửi lại liên kết xác minh</a>
      </div>
    )
  }
  return (
    <form className="passport-body" onSubmit={submit} noValidate>
      {formError && <p className="auth-alert is-error" role="alert">{formError}</p>}
      <AuthField label="Họ và tên" name="name" autoComplete="name" placeholder="Nguyễn Minh Anh" error={errors.name} />
      <AuthField label="Email" name="email" type="email" autoComplete="email" placeholder="ten@email.vn" error={errors.email} />
      <AuthField label="Số điện thoại" name="phone" type="tel" autoComplete="tel" placeholder="0901 234 567" error={errors.phone} />
      <NewPasswordFields
        helper="Tối thiểu 8 ký tự, gồm chữ và số"
        passwordError={errors.password}
        confirmError={errors.confirm}
        onEdit={() => setErrors((current) => ({ ...current, confirm: undefined }))}
      />
      <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Đang tạo tài khoản…' : 'Tạo tài khoản'}</button>
    </form>
  )
}

const requestReset = async (email: string) => {
  const result = await requestPasswordReset(email)
  return result.ok ? undefined : failureMessage(result)
}

export function ForgotForm({ onSent, onBack }: { onSent: (email: string) => void; onBack: () => void }) {
  return <ForgotPasswordForm request={requestReset} onSent={onSent} onBack={onBack} />
}

export function ResetSent({ email, onBack }: { email: string; onBack: () => void }) {
  return <ResetLinkSent email={email} request={requestReset} onBack={onBack} verificationHref="/xac-minh-email" />
}
