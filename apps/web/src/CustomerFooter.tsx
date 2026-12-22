import { Logo, getPortalUrl } from '@dinevina/shared'

const iconProps = {
  width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true,
}

/** Chân trang của web khách theo Figma "7. Customer v2" (tone sáng). */
export function CustomerFooter({ onAssistant, onWorkspace }: { onAssistant?: () => void; onWorkspace?: () => void }) {
  const partnerUrl = getPortalUrl('partner')
  return (
    <footer className="site-footer customer-footer">
      <div className="content-width customer-footer-grid">
        <div className="customer-footer-brand">
          <Logo />
          <p>Nền tảng khám phá và đặt bàn nhà hàng Việt tại TP. Hồ Chí Minh. Xác nhận nhanh, không phí đặt chỗ.</p>
        </div>
        <nav aria-labelledby="footer-diner">
          <h2 id="footer-diner">Thực khách</h2>
          <a href="/#restaurants">Khám phá nhà hàng</a>
          <a href="/#deals">Ưu đãi đang chạy</a>
          <a href="/#events">Đặt tiệc</a>
          <a href="/" onClick={(event) => { if (onAssistant) { event.preventDefault(); onAssistant() } }}>Trợ lý Dine AI</a>
          {onWorkspace && <a href="/" onClick={(event) => { event.preventDefault(); onWorkspace() }}>Lịch của tôi</a>}
        </nav>
        <nav aria-labelledby="footer-partner">
          <h2 id="footer-partner">Nhà hàng</h2>
          <a href={partnerUrl}>Đăng ký đối tác</a>
          <a href={partnerUrl}>Đăng nhập Cổng đối tác</a>
          <span>Quy tắc nội dung</span>
        </nav>
        <nav aria-labelledby="footer-about">
          <h2 id="footer-about">Về DineVina</h2>
          <a href="/gioi-thieu">Giới thiệu</a>
          <a href="/gioi-thieu#doi-ngu">Đội ngũ phát triển</a>
          <a href="/gioi-thieu#lien-he">Liên hệ</a>
        </nav>
        <div>
          <h2>Liên hệ</h2>
          <address className="customer-footer-contact">
            <a href="tel:19006868">
              <svg {...iconProps}><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" /></svg>
              Hotline 1900 6868
            </a>
            <a href="mailto:hoangcaophong.work@gmail.com">
              <svg {...iconProps}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
              hoangcaophong.work@gmail.com
            </a>
            <span>
              <svg {...iconProps}><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" /></svg>
              227 Nguyễn Văn Cừ, phường Chợ Quán, TP. Hồ Chí Minh
            </span>
          </address>
        </div>
      </div>
      <div className="content-width customer-footer-bottom">
        <p>© 2026 DineVina. Đồ án CSC13002, nhóm 8.</p>
        <div><span>Điều khoản sử dụng</span><span>Chính sách bảo mật</span></div>
      </div>
    </footer>
  )
}
