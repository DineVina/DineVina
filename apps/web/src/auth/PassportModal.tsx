import { useState } from 'react'
import { ReservationDialog } from '@dinevina/shared'
import { ForgotForm, LoginForm, RegisterForm, ResetSent } from './PassportForms'
import type { CustomerAccount } from './customerAuth'

type View = 'login' | 'register' | 'forgot' | 'sent'

const TITLES: Record<View, string> = {
  login: 'Đăng nhập để quản lý hành trình',
  register: 'Tạo tài khoản DineVina',
  forgot: 'Quên mật khẩu?',
  sent: 'Kiểm tra email của bạn',
}

export default function PassportModal({
  initialView = 'login',
  onClose,
  onSignedIn,
}: {
  initialView?: View
  onClose: () => void
  onSignedIn: (account: CustomerAccount) => void
}) {
  const [view, setView] = useState<View>(initialView)
  const [sentTo, setSentTo] = useState('')
  const showTabs = view === 'login' || view === 'register'

  return (
    <ReservationDialog label={`DineVina Passport · ${TITLES[view]}`} className="passport-modal" onClose={onClose}>
      <header className="passport-head">
        <p className="auth-overline">DineVina Passport</p>
        <h2>{TITLES[view]}</h2>
      </header>
      {showTabs && (
        <div className="passport-tabs" role="tablist" aria-label="Chế độ tài khoản">
          <button type="button" role="tab" aria-selected={view === 'login'} onClick={() => setView('login')}>Đăng nhập</button>
          <button type="button" role="tab" aria-selected={view === 'register'} onClick={() => setView('register')}>Đăng ký</button>
        </div>
      )}
      {view === 'login' && <LoginForm onSuccess={onSignedIn} onForgot={() => setView('forgot')} />}
      {view === 'register' && <RegisterForm onSuccess={onSignedIn} />}
      {view === 'forgot' && (
        <ForgotForm
          onBack={() => setView('login')}
          onSent={(email) => {
            setSentTo(email)
            setView('sent')
          }}
        />
      )}
      {view === 'sent' && <ResetSent email={sentTo} onBack={() => setView('login')} />}
    </ReservationDialog>
  )
}
