import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { I18nProvider } from '@dinevina/shared'
import '@dinevina/shared/styles/base.css'
import '@dinevina/shared/styles/reservations.css'
import '@dinevina/shared/styles/promotions.css'
import '@dinevina/shared/styles/auth.css'
import App from './App'
import CustomerLoginPage from './auth/CustomerLoginPage'
import ResetPasswordPage from './auth/ResetPasswordPage'

const path = window.location.pathname.replace(/\/$/, '')

function Root() {
  if (path === '/login/user') return <CustomerLoginPage />
  if (path === '/dat-lai-mat-khau') return <ResetPasswordPage />
  return <App />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider>
      <Root />
    </I18nProvider>
  </StrictMode>,
)
