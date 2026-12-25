import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@dinevina/shared/styles/base.css'
import '@dinevina/shared/styles/reservations.css'
import '@dinevina/shared/styles/promotions.css'
import '@dinevina/shared/styles/events.css'
import '@dinevina/shared/styles/auth.css'
import './customer-v2.css'
import './theme-dark.css'
import App from './App'
import CustomerLoginPage from './auth/CustomerLoginPage'
import ResetPasswordPage from './auth/ResetPasswordPage'
import VerifyEmailPage from './auth/VerifyEmailPage'

const path = window.location.pathname.replace(/\/$/, '')

function Root() {
  if (path === '/login/user') return <CustomerLoginPage />
  if (path === '/xac-minh-email') return <VerifyEmailPage />
  if (path === '/dat-lai-mat-khau') return <ResetPasswordPage />
  return <App />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)
