import { useState } from 'react'
import type { FormEvent } from 'react'
import {
  AuthField,
  ForgotPasswordForm,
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
import { useT } from '../i18n'
import { registerCustomer, requestPasswordReset, signInCustomer } from './customerAuth'
import type { AuthFailure, CustomerAccount } from './customerAuth'

const value = (form: FormData, key: string) => String(form.get(key) ?? '')

function WrongPortalAlert() {
  const { t } = useT()
  return (
    <div className="auth-alert" role="alert">
      <strong>{t('auth.wrongPortalTitle')}</strong>
      <p>{t('auth.wrongPortalBody')}</p>
      <a href={getPortalUrl('partner')}>{t('auth.wrongPortalLink')}</a>
    </div>
  )
}

function useFailureMessage() {
  const { t } = useT()
  return (failure: AuthFailure): string => {
    if (failure.reason === 'invalid_credentials') {
      return failure.attemptsLeft === undefined
        ? t('auth.invalidCreds')
        : t('auth.invalidCredsLeft', { left: failure.attemptsLeft })
    }
    if (failure.reason === 'email_taken') return t('auth.emailTaken')
    return t('auth.unavailable')
  }
}

export function LoginForm({ onSuccess, onForgot }: { onSuccess: (account: CustomerAccount) => void; onForgot: () => void }) {
  const { locale, t } = useT()
  const failureMessage = useFailureMessage()
  const [errors, setErrors] = useState<FieldErrors<'email' | 'password'>>({})
  const [wrongPortal, setWrongPortal] = useState(false)
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const next = {
      email: validateEmail(value(form, 'email'), locale),
      password: validatePasswordPresent(value(form, 'password'), locale),
    }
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
      <AuthField label="Email" name="email" type="email" autoComplete="email" placeholder={t('auth.emailPlaceholder')} error={errors.email} />
      <AuthField label={t('auth.password')} name="password" type="password" autoComplete="current-password" error={errors.password} />
      <button className="auth-submit" type="submit" disabled={busy}>{busy ? t('auth.submittingLogin') : t('auth.submitLogin')}</button>
      <button className="auth-link" type="button" onClick={onForgot}>{t('auth.forgotModalLink')}</button>
      {!wrongPortal && <a className="auth-link" href={getPortalUrl('partner')}>{t('auth.partnerModalLink')}</a>}
    </form>
  )
}

type RegisterKey = 'name' | 'email' | 'phone' | 'password' | 'confirm'

export function RegisterForm({ onSuccess }: { onSuccess: (account: CustomerAccount) => void }) {
  const { locale, t } = useT()
  const failureMessage = useFailureMessage()
  const [errors, setErrors] = useState<FieldErrors<RegisterKey>>({})
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const password = value(form, 'password')
    const next: FieldErrors<RegisterKey> = {
      name: validateName(value(form, 'name'), locale),
      email: validateEmail(value(form, 'email'), locale),
      phone: validatePhone(value(form, 'phone'), true, locale),
      password: validateNewPassword(password, locale),
      confirm: validatePasswordConfirm(password, value(form, 'confirm'), locale),
    }
    setErrors(next)
    if (hasErrors(next) || busy) return
    setBusy(true)
    const result = await registerCustomer({ name: value(form, 'name'), email: value(form, 'email'), phone: value(form, 'phone'), password })
    setBusy(false)
    if (result.ok) return onSuccess(result.account)
    setErrors(result.reason === 'email_taken' ? { email: failureMessage(result) } : { confirm: failureMessage(result) })
  }

  return (
    <form className="passport-body" onSubmit={submit} noValidate>
      <AuthField label={t('auth.fullName')} name="name" autoComplete="name" placeholder={t('auth.namePlaceholder')} error={errors.name} />
      <AuthField label="Email" name="email" type="email" autoComplete="email" placeholder={t('auth.emailPlaceholder')} error={errors.email} />
      <AuthField label={t('auth.phone')} name="phone" type="tel" autoComplete="tel" placeholder="0901 234 567" error={errors.phone} />
      <AuthField label={t('auth.password')} name="password" type="password" autoComplete="new-password" helper={t('auth.passwordHelper')} error={errors.password} />
      <AuthField label={t('auth.confirmPassword')} name="confirm" type="password" autoComplete="new-password" error={errors.confirm} />
      <button className="auth-submit" type="submit" disabled={busy}>{busy ? t('auth.submittingRegister') : t('auth.submitRegister')}</button>
    </form>
  )
}

export function ForgotForm({ onSent, onBack }: { onSent: (email: string) => void; onBack: () => void }) {
  const failureMessage = useFailureMessage()
  const requestReset = async (email: string) => {
    const result = await requestPasswordReset(email)
    return result.ok ? undefined : failureMessage(result)
  }
  return <ForgotPasswordForm request={requestReset} onSent={onSent} onBack={onBack} />
}

export function ResetSent({ email, onBack }: { email: string; onBack: () => void }) {
  const failureMessage = useFailureMessage()
  const requestReset = async (target: string) => {
    const result = await requestPasswordReset(target)
    return result.ok ? undefined : failureMessage(result)
  }
  return <ResetLinkSent email={email} request={requestReset} onBack={onBack} />
}
