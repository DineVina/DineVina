import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { AuthField, AuthSplitLayout, authIcons, getPortalUrl, hasErrors, validateEmailOrPhone, validatePasswordPresent } from '@dinevina/shared'
import type { FieldErrors } from '@dinevina/shared'
import { useT } from '../i18n'
import { customerBrand } from './customerBrand'
import { ForgotForm, RegisterForm, ResetSent } from './PassportForms'
import { signInCustomer } from './customerAuth'

type View = 'login' | 'register' | 'forgot' | 'sent'

const goHome = () => window.location.assign('/')

function LoginCard({ onRegister, onForgot }: { onRegister: () => void; onForgot: () => void }) {
  const { locale, t } = useT()
  const [errors, setErrors] = useState<FieldErrors<'identifier' | 'password'>>({})
  const [wrongPortal, setWrongPortal] = useState(false)
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const identifier = String(form.get('identifier') ?? '')
    const password = String(form.get('password') ?? '')
    const next = {
      identifier: validateEmailOrPhone(identifier, locale),
      password: validatePasswordPresent(password, locale),
    }
    setErrors(next)
    setWrongPortal(false)
    if (hasErrors(next) || busy) return
    setBusy(true)
    const result = await signInCustomer(identifier, password, form.get('remember') === 'on')
    setBusy(false)
    if (result.ok) return goHome()
    if (result.reason === 'wrong_portal') return setWrongPortal(true)
    setErrors({ password: t('auth.invalidCredsId') })
  }

  return (
    <form className="auth-card" onSubmit={submit} noValidate>
      <div className="auth-card-head">
        <h2>{t('auth.loginTitle')}</h2>
        <p className="auth-muted">{t('auth.loginWelcome')}</p>
      </div>
      {wrongPortal && (
        <div className="auth-alert" role="alert">
          <strong>{t('auth.wrongPortalTitle')}</strong>
          <p>{t('auth.wrongPortalBody')}</p>
          <a href={getPortalUrl('partner')}>{t('auth.wrongPortalLink')}</a>
        </div>
      )}
      <AuthField label={t('auth.emailOrPhone')} name="identifier" autoComplete="username" placeholder={t('auth.emailPlaceholder')} error={errors.identifier} />
      <AuthField label={t('auth.password')} name="password" type="password" autoComplete="current-password" error={errors.password} />
      <div className="auth-row">
        <label className="auth-check"><input type="checkbox" name="remember" defaultChecked /> {t('auth.remember')}</label>
        <button className="auth-link" type="button" onClick={onForgot}>{t('auth.forgotLink')}</button>
      </div>
      <button className="auth-submit" type="submit" disabled={busy}>{busy ? t('auth.submittingLogin') : t('auth.submitLogin')}</button>
      <div className="auth-divider">{t('auth.or')}</div>
      <button className="auth-secondary" type="button" onClick={goHome}>{t('auth.continueGuest')}</button>
      <p className="auth-switch">{t('auth.noAccount')}<button type="button" onClick={onRegister}>{t('auth.tabRegister')}</button></p>
      <div className="auth-partner-hint">
        <img src={authIcons.store} alt="" width={16} height={16} />
        <span>{t('auth.partnerHint')}</span>
        <a href={getPortalUrl('partner')}>{t('auth.partnerLoginLink')}</a>
      </div>
    </form>
  )
}

export default function CustomerLoginPage() {
  const { locale, t } = useT()
  const [view, setView] = useState<View>('login')
  const [sentTo, setSentTo] = useState('')
  const back = () => setView('login')

  useEffect(() => {
    document.title = `DineVina — ${t('auth.loginTitle')}`
  }, [locale, t])

  const headings: Record<Exclude<View, 'login'>, [string, string]> = {
    register: [t('auth.registerTitle'), t('auth.registerSub')],
    forgot: [t('auth.forgotTitle'), t('auth.forgotSub')],
    sent: [t('auth.sentTitle'), t('auth.sentSub')],
  }

  return (
    <AuthSplitLayout {...customerBrand('/login/user', locale)}>
      {view === 'login' ? (
        <LoginCard onRegister={() => setView('register')} onForgot={() => setView('forgot')} />
      ) : (
        <section className="auth-card" aria-label={headings[view][0]}>
          <div className="auth-card-head">
            <h2>{headings[view][0]}</h2>
            <p className="auth-muted">{headings[view][1]}</p>
          </div>
          {view === 'register' && <RegisterForm onSuccess={goHome} />}
          {view === 'forgot' && <ForgotForm onBack={back} onSent={(email) => { setSentTo(email); setView('sent') }} />}
          {view === 'sent' && <ResetSent email={sentTo} onBack={back} />}
          {view === 'register' && <p className="auth-switch">{t('auth.haveAccount')}<button type="button" onClick={back}>{t('auth.tabLogin')}</button></p>}
        </section>
      )}
    </AuthSplitLayout>
  )
}
