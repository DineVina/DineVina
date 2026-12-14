export function Logo() {
  return (
    <a className="brand" href="/" aria-label="DineVina - Trang chủ">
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
  return (
    <>
      <header className="site-header">
        <Logo />
        <nav aria-label="Điều hướng chính">
          <a className={isAbout ? '' : 'active'} href="/#restaurants">Khám phá</a>
          <a href="/#deals">Ưu đãi</a>
          <a href="/#events">Đặt tiệc</a>
          <a className={isAbout ? 'active' : ''} href="/gioi-thieu">Giới thiệu</a>
          <a href="/#for-partners">Dành cho nhà hàng</a>
        </nav>
        <div className="header-actions">
          {!isAbout && (
            <button type="button" className="ghost-button" onClick={onAssistant}>
              ✦ Trợ lý AI
            </button>
          )}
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
          <button type="button" className="account-button" onClick={onAccount}>
            {userName || 'Đăng nhập'}
          </button>
        </div>
      </header>
      <nav className="mobile-subnav" aria-label="Điều hướng nhanh">
        <a className={isAbout ? '' : 'active'} href="/#restaurants">Khám phá</a>
        <a href="/#deals">Ưu đãi</a>
        <a href="/#events">Đặt tiệc</a>
        <a className={isAbout ? 'active' : ''} href="/gioi-thieu">Giới thiệu</a>
        <a href="/#for-partners">Dành cho nhà hàng</a>
      </nav>
    </>
  )
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="content-width footer-inner">
        <p>Prototype cho môn Introduction to Software Engineering · Group 8</p>
        <div className="footer-links">
          <a href="/#restaurants">Khám phá</a>
          <a href="/#events">Đặt tiệc</a>
          <a href="/gioi-thieu">Giới thiệu</a>
          <a href="/#for-partners">Đối tác</a>
        </div>
        <span>© 2026 DineVina</span>
      </div>
      <div className="footer-divider" />
      <section className="content-width business-info" aria-labelledby="business-info-title">
        <div className="business-info-heading">
          <Logo />
          <h2 id="business-info-title">THÔNG TIN DOANH NGHIỆP</h2>
          <address className="business-contact-list">
            <p><b>Địa chỉ:</b> 227 Nguyễn Văn Cừ, phường Chợ Quán, TP Hồ Chí Minh</p>
            <p><b>Email:</b> <a href="mailto:hoangcaophong.works@gmail.com">hoangcaophong.works@gmail.com</a></p>
          </address>
        </div>
      </section>
    </footer>
  )
}
