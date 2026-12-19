import type { ReactNode } from 'react'
import { authIcons } from '../assets/icons'
import ReservationDialog from './ReservationDialog'

/** 403 / 404 system page inside a portal (Figma "B-403", "B-404", "A-403", "A-404"). */
export function StatusScreen({
  code,
  title,
  path,
  icon = 'lock',
  children,
  actions,
  note,
}: {
  code: string
  title: string
  path?: string
  icon?: 'lock' | 'none'
  children: ReactNode
  actions: ReactNode
  note?: ReactNode
}) {
  return (
    <section className="status-screen" aria-labelledby="status-title">
      <div className="status-card">
        {path && <p className="auth-url"><img src={authIcons.lock} alt="" width={12} height={12} />{path}</p>}
        {icon === 'lock'
          ? <span className="status-icon" aria-hidden="true"><img src={authIcons.lockLarge} alt="" width={40} height={40} /></span>
          : <span className="status-icon status-code" aria-hidden="true">404</span>}
        <p className="auth-overline">{code}</p>
        <h1 id="status-title">{title}</h1>
        <p className="status-text">{children}</p>
        <div className="status-actions">{actions}</div>
      </div>
      {note && (
        <p className="status-note"><img src={authIcons.info} alt="" width={16} height={16} />{note}</p>
      )}
    </section>
  )
}

/** "Phiên đăng nhập đã hết hạn" dialog (Figma "B-session", "A-session"). */
export function SessionExpiredDialog({
  title,
  children,
  nextPath,
  onSignIn,
}: {
  title: string
  children: ReactNode
  nextPath?: string
  onSignIn: () => void
}) {
  return (
    <ReservationDialog label={title} className="session-dialog" onClose={onSignIn}>
      <span className="session-icon" aria-hidden="true"><img src={authIcons.clockAlert} alt="" width={32} height={32} /></span>
      <h2>{title}</h2>
      <p className="status-text">{children}</p>
      {nextPath && (
        <p className="session-next"><img src={authIcons.arrowRight} alt="" width={14} height={14} />{nextPath}</p>
      )}
      <button type="button" className="auth-submit" onClick={onSignIn}>Đăng nhập lại</button>
    </ReservationDialog>
  )
}
