import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@dinevina/shared/styles/base.css'
import '@dinevina/shared/styles/auth.css'
import '@dinevina/shared/styles/reservations.css'
import '@dinevina/shared/styles/staffReservations.css'
import '@dinevina/shared/styles/promotions.css'
import '@dinevina/shared/styles/onboarding.css'
import '@dinevina/shared/styles/events.css'
import './partner-v2.css'
import App from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
