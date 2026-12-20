import { getPortalUrl } from '../api/client'
import type { PortalKind } from '../api/client'
import { useOptionalLocale } from '../i18n/I18nContext'
import { LanguageSwitcher } from '../i18n/LanguageSwitcher'

export function Logo({ href = '/' }: { href?: string }) {
  const en = useOptionalLocale()?.locale === 'en'
  return (
    <a className="brand" href={href} aria-label={en ? 'DineVina - Home' : 'DineVina - Trang chủ'}>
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
}: {
  isAbout?: boolean
  onAssistant?: () => void
  onAccount?: () => void
  onWorkspace?: () => void
  onNotifications?: () => void
  userName?: string
  unreadCount?: number
}) {
  const partnerPortal = getPortalUrl('partner')
  const localeCtx = useOptionalLocale()
  const en = localeCtx?.locale === 'en'
  const navLinks = (
    <>
      <a className={isAbout ? '' : 'active'} href="/#restaurants">{en ? 'Discover' : 'Khám phá'}</a>
      <a href="/#deals">{en ? 'Deals' : 'Ưu đãi'}</a>
      <a href="/#events">{en ? 'Events' : 'Đặt tiệc'}</a>
      <a className={isAbout ? 'active' : ''} href="/gioi-thieu">{en ? 'About' : 'Giới thiệu'}</a>
      <a href={partnerPortal}>{en ? 'For Restaurants' : 'Dành cho nhà hàng'}</a>
    </>
  )

  return (
    <>
      <header className="site-header">
        <Logo />
        <nav aria-label={en ? 'Main navigation' : 'Điều hướng chính'}>{navLinks}</nav>
        <div className="header-actions">
          {localeCtx && <LanguageSwitcher />}
          {!isAbout && (
            <button type="button" className="ghost-button" onClick={onAssistant}>
              {en ? '✦ AI Assistant' : '✦ Trợ lý AI'}
            </button>
          )}
          {userName && (
            <button
              type="button"
              className="header-icon-button"
              onClick={onNotifications}
              aria-label={en ? `Notifications, ${unreadCount} unread` : `Thông báo, ${unreadCount} chưa đọc`}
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
              {en ? 'My Schedule' : 'Lịch của tôi'}
            </button>
          )}
          <button type="button" className="account-button" onClick={onAccount}>
            {userName || (en ? 'Sign in' : 'Đăng nhập')}
          </button>
        </div>
      </header>
      <nav className="mobile-subnav" aria-label={en ? 'Quick navigation' : 'Điều hướng nhanh'}>{navLinks}</nav>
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
        <a className={portal === 'partner' ? 'active' : ''} href={getPortalUrl('partner')}>
          Cổng đối tác
        </a>
        <a className={portal === 'admin' ? 'active' : ''} href={getPortalUrl('admin')}>
          Cổng quản trị
        </a>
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

export function SiteFooter() {
  const webUrl = getPortalUrl('web')
  const partnerUrl = getPortalUrl('partner')
  const en = useOptionalLocale()?.locale === 'en'

  return (
    <footer className="site-footer">
      <div className="content-width footer-inner">
        <p>{en ? 'Prototype for Introduction to Software Engineering · Group 8' : 'Prototype cho môn Introduction to Software Engineering · Group 8'}</p>
        <div className="footer-links">
          <a href={`${webUrl}/#restaurants`}>{en ? 'Discover' : 'Khám phá'}</a>
          <a href={`${webUrl}/#events`}>{en ? 'Events' : 'Đặt tiệc'}</a>
          <a href={`${webUrl}/gioi-thieu`}>{en ? 'About' : 'Giới thiệu'}</a>
          <a href={partnerUrl}>{en ? 'Partners' : 'Đối tác'}</a>
        </div>
        <span>© 2026 DineVina</span>
      </div>
      <div className="footer-divider" />
      <section className="content-width business-info" aria-labelledby="business-info-title">
        <div className="business-info-heading">
          <Logo href={webUrl} />
          <h2 id="business-info-title">{en ? 'BUSINESS INFORMATION' : 'THÔNG TIN DOANH NGHIỆP'}</h2>
          <address className="business-contact-list">
            <p>
              <b>{en ? 'Address:' : 'Địa chỉ:'}</b>{' '}
              {en ? '227 Nguyen Van Cu, Cho Quan Ward, Ho Chi Minh City' : '227 Nguyễn Văn Cừ, phường Chợ Quán, TP Hồ Chí Minh'}
            </p>
            <p><b>Email:</b> <a href="mailto:hoangcaophong.works@gmail.com">hoangcaophong.works@gmail.com</a></p>
          </address>
        </div>
      </section>
    </footer>
  )
}
