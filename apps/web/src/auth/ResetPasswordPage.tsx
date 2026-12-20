import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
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
import { useT } from '../i18n'
import { customerBrand } from './customerBrand'
import { requestPasswordReset, resetPassword } from './customerAuth'

// Opened from the e-mailed link: /dat-lai-mat-khau?token=… (Figma section C6).
type View = 'form' | 'done' | 'expired' | 'sent'

const goToLogin = () => window.location.assign('/login/user')

function NewPasswordForm({ token, onDone, onExpired }: { token: string; onDone: (email: string) => void; onExpired: () => void }) {
  const { locale, t } = useT()
  const [errors, setErrors] = useState<FieldErrors<'password' | 'confirm'>>({})
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const password = String(form.get('password') ?? '')
    const next = {
      password: validateNewPassword(password, locale),
      confirm: validatePasswordConfirm(password, String(form.get('confirm') ?? ''), locale),
    }
    setErrors(next)
    setFailure('')
    if (hasErrors(next) || busy) return
    setBusy(true)
    const result = await resetPassword(token, password)
    setBusy(false)
    if (result.ok) return onDone(result.email)
    if (result.reason === 'invalid_token') return onExpired()
    setFailure(t('auth.resetErrorBody'))
  }

  return (
    <form className="auth-card" onSubmit={submit} noValidate>
      <div className="auth-card-head">
        <h2>{t('auth.resetHeading')}</h2>
        <p className="auth-muted">{t('auth.resetSub')}</p>
      </div>
      {failure && <AuthBanner tone="error" title={t('auth.resetErrorTitle')}>{failure}</AuthBanner>}
      <AuthField label={t('auth.newPassword')} name="password" type="password" autoComplete="new-password" helper={t('auth.passwordHelper')} error={errors.password} />
      <AuthField label={t('auth.confirmNewPassword')} name="confirm" type="password" autoComplete="new-password" error={errors.confirm} />
      <button className="auth-submit" type="submit" disabled={busy}>{busy ? t('auth.saving') : t('auth.resetSave')}</button>
      <button className="auth-secondary" type="button" onClick={goToLogin}>{t('auth.backToLogin')}</button>
    </form>
  )
}

function ExpiredLink({ onSent }: { onSent: (email: string) => void }) {
  const { locale, t } = useT()
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const email = String(new FormData(event.currentTarget).get('email') ?? '').trim()
    const problem = validateEmail(email, locale)
    setError(problem)
    if (problem || busy) return
    setBusy(true)
    const result = await requestPasswordReset(email)
    setBusy(false)
    if (!result.ok) setError(t('auth.unavailable'))
    else onSent(email)
  }

  return (
    <form className="auth-card" onSubmit={submit} noValidate>
      <div className="auth-card-head">
        <h2>{t('auth.expiredTitle')}</h2>
        <p className="auth-muted">{t('auth.expiredSub')}</p>
      </div>
      <AuthBanner tone="error" title={t('auth.expiredAlertTitle')}>
        {t('auth.expiredAlertBody')}
      </AuthBanner>
      <AuthField label="Email" name="email" type="email" autoComplete="email" placeholder={t('auth.emailPlaceholder')} error={error} />
      <button className="auth-submit" type="submit" disabled={busy}>{busy ? t('auth.sending') : t('auth.resendLink')}</button>
      <button className="auth-secondary" type="button" onClick={goToLogin}>{t('auth.backToLogin')}</button>
    </form>
  )
}

export default function ResetPasswordPage() {
  const { locale, t } = useT()
  const token = new URLSearchParams(window.location.search).get('token')?.trim() ?? ''
  const [view, setView] = useState<View>(token ? 'form' : 'expired')
  const [email, setEmail] = useState('')

  useEffect(() => {
    document.title = `DineVina — ${t('auth.resetHeading')}`
  }, [locale, t])

  const requestReset = async (target: string) => {
    const result = await requestPasswordReset(target)
    return result.ok ? undefined : t('auth.unavailable')
  }

  return (
    <AuthSplitLayout {...customerBrand('/dat-lai-mat-khau', locale)}>
      {view === 'form' && (
        <NewPasswordForm token={token} onExpired={() => setView('expired')} onDone={(account) => { setEmail(account); setView('done') }} />
      )}
      {view === 'done' && (
        <section className="auth-card auth-success" aria-labelledby="reset-done">
          <span className="auth-success-icon" aria-hidden="true"><img src={authIcons.checkSuccess} alt="" width={32} height={32} /></span>
          <h2 id="reset-done">{t('auth.resetDoneTitle')}</h2>
          <p className="auth-muted" role="status">{t('auth.resetDoneBody', { email })}</p>
          <button className="auth-submit" type="button" onClick={goToLogin}>{t('auth.loginWithNewPass')}</button>
        </section>
      )}
      {view === 'expired' && <ExpiredLink onSent={(sentTo) => { setEmail(sentTo); setView('sent') }} />}
      {view === 'sent' && (
        <section className="auth-card" aria-label={t('auth.sentTitle')}>
          <div className="auth-card-head"><h2>{t('auth.sentTitle')}</h2></div>
          <ResetLinkSent email={email} request={requestReset} onBack={goToLogin} />
        </section>
      )}
    </AuthSplitLayout>
  )
}
