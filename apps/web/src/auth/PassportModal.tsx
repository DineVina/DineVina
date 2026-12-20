import { useState } from 'react'
import { ReservationDialog } from '@dinevina/shared'
import { useT } from '../i18n'
import { ForgotForm, LoginForm, RegisterForm, ResetSent } from './PassportForms'
import type { CustomerAccount } from './customerAuth'

type View = 'login' | 'register' | 'forgot' | 'sent'

export default function PassportModal({
  initialView = 'login',
  onClose,
  onSignedIn,
}: {
  initialView?: View
  onClose: () => void
  onSignedIn: (account: CustomerAccount) => void
}) {
  const { t } = useT()
  const [view, setView] = useState<View>(initialView)
  const [sentTo, setSentTo] = useState('')
  const showTabs = view === 'login' || view === 'register'
  const titles: Record<View, string> = {
    login: t('auth.loginModalTitle'),
    register: t('auth.registerModalTitle'),
    forgot: t('auth.forgotTitle'),
    sent: t('auth.sentTitle'),
  }

  return (
    <ReservationDialog label={`DineVina Passport · ${titles[view]}`} className="passport-modal" onClose={onClose}>
      <header className="passport-head">
        <p className="auth-overline">DineVina Passport</p>
        <h2>{titles[view]}</h2>
      </header>
      {showTabs && (
        <div className="passport-tabs" role="tablist" aria-label={t('auth.tabsLabel')}>
          <button type="button" role="tab" aria-selected={view === 'login'} onClick={() => setView('login')}>{t('auth.tabLogin')}</button>
          <button type="button" role="tab" aria-selected={view === 'register'} onClick={() => setView('register')}>{t('auth.tabRegister')}</button>
        </div>
      )}
      {view === 'login' && <LoginForm onSuccess={onSignedIn} onForgot={() => setView('forgot')} />}
      {view === 'register' && <RegisterForm onSuccess={onSignedIn} />}
      {view === 'forgot' && (
        <ForgotForm
          onBack={() => setView('login')}
          onSent={(email) => { setSentTo(email); setView('sent') }}
        />
      )}
      {view === 'sent' && <ResetSent email={sentTo} onBack={() => setView('login')} />}
    </ReservationDialog>
  )
}
