import { getPortalUrl } from '../api/client'
import type { PortalKind } from '../api/client'
import ThemeToggle from './ThemeToggle'

export function Logo({ href = '/' }: { href?: string }) {
  return (
    <a className="brand" href={href} aria-label="DineVina - Trang chủ">
      <span className="brand-mark" aria-hidden="true">D</span>
      <span>Dine<span>Vina</span></span>
    </a>
  )
}

export function SiteHeader({
  isAbout = false,
  onAssistant,
  onAccount,
  onWorkspace,
  onNotifications,
  userName,
  unreadCount = 0,
  restoring = false,
}: {
  isAbout?: boolean
  onAssistant?: () => void
  onAccount?: () => void
  onWorkspace?: () => void
  onNotifications?: () => void
  userName?: string
  unreadCount?: number
  /** Đang kiểm tra phiên: chưa biết khách đã đăng nhập hay chưa. */
  restoring?: boolean
}) {
  return (
    <>
      <header className="site-header">
        <Logo />
        <nav aria-label="Điều hướng chính">
          <a className={isAbout ? '' : 'active'} href="/#restaurants">Khám phá</a>
          <a href="/#deals">Ưu đãi</a>
          <a href="/#events">Đặt tiệc</a>
          <a className={isAbout ? 'active' : ''} href="/gioi-thieu">Giới thiệu</a>
        </nav>
        <div className="header-actions">
          {!isAbout && (
            <button type="button" className="ghost-button" onClick={onAssistant}>
              ✦ Trợ lý AI
            </button>
          )}
          <ThemeToggle />
          {userName && (
            <button
              type="button"
              className="header-icon-button"
              onClick={onNotifications}
              aria-label={`Thông báo, ${unreadCount} chưa đọc`}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
              {unreadCount > 0 && <span>{unreadCount}</span>}
            </button>
          )}
          {userName && (
            <button type="button" className="ghost-button workspace-button" onClick={onWorkspace}>
              Lịch của tôi
            </button>
          )}
          <button type="button" className="account-button" onClick={onAccount} disabled={restoring} aria-busy={restoring}>
            {restoring ? 'Tài khoản' : userName || 'Đăng nhập'}
          </button>
        </div>
      </header>
      <nav className="mobile-subnav" aria-label="Điều hướng nhanh">
        <a className={isAbout ? '' : 'active'} href="/#restaurants">Khám phá</a>
        <a href="/#deals">Ưu đãi</a>
        <a href="/#events">Đặt tiệc</a>
        <a className={isAbout ? 'active' : ''} href="/gioi-thieu">Giới thiệu</a>
      </nav>
    </>
  )
}

export function PortalHeader({
  portal,
  badge,
  userLabel,
  onSignOut,
}: {
  portal: PortalKind
  badge: string
  userLabel?: string
  onSignOut?: () => void
}) {
  const webUrl = getPortalUrl('web')
  return (
    <header className="site-header">
      <div className="portal-brand-wrap">
        <Logo href={webUrl} />
        <span className="portal-role-badge" data-portal={portal}>{badge}</span>
      </div>
      <nav aria-label="Liên kết cổng">
        <a href={webUrl}>Trang thực khách</a>
        {portal === 'partner' && (
          <a className="active" href={getPortalUrl('partner')}>
            Cổng đối tác
          </a>
        )}
        {portal === 'admin' && (
          <a className="active" href={getPortalUrl('admin')}>
            Cổng quản trị
          </a>
        )}
      </nav>
      <div className="header-actions">
        {userLabel && <span className="portal-user-chip">{userLabel}</span>}
        {onSignOut && (
          <button type="button" className="outline-button" onClick={onSignOut}>
            Đăng xuất
          </button>
        )}
      </div>
    </header>
  )
}

export function SiteFooter({ portal }: { portal?: PortalKind } = {}) {
  const webUrl = getPortalUrl('web')
  const partnerUrl = getPortalUrl('partner')

  return (
    <footer className="site-footer">
      <div className="content-width footer-inner">
        <p>Prototype cho môn Introduction to Software Engineering · Group 8</p>
        <div className="footer-links">
          <a href={`${webUrl}/#restaurants`}>Khám phá</a>
          <a href={`${webUrl}/#events`}>Đặt tiệc</a>
          <a href={`${webUrl}/gioi-thieu`}>Giới thiệu</a>
          {portal !== 'admin' && <a href={partnerUrl}>Đối tác</a>}
        </div>
        <span>© 2026 DineVina</span>
      </div>
      <div className="footer-divider" />
      <section className="content-width business-info" aria-labelledby="business-info-title">
        <div className="business-info-heading">
          <Logo href={webUrl} />
          <h2 id="business-info-title">THÔNG TIN DOANH NGHIỆP</h2>
          <address className="business-contact-list">
            <p><b>Địa chỉ:</b> 227 Nguyễn Văn Cừ, phường Chợ Quán, TP Hồ Chí Minh</p>
            <p><b>Email:</b> <a href="mailto:hoangcaophong.work@gmail.com">hoangcaophong.work@gmail.com</a></p>
          </address>
        </div>
      </section>
    </footer>
  )
}
