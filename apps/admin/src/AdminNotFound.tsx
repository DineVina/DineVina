import { AdminIcon } from './AdminSidebar'

export default function AdminNotFound({ path }: { path: string }) {
  return (
    <section className="av2-status-card" aria-labelledby="admin-404-title">
      <p className="av2-url-pill"><AdminIcon name="lock" />{path}</p>
      <span className="av2-status-icon" aria-hidden="true"><AdminIcon name="reservations" /></span>
      <p className="av2-status-code">404 · Không tìm thấy trang</p>
      <h2 id="admin-404-title">Trang này không tồn tại trong trang quản trị</h2>
      <p className="av2-status-text">
        Đường dẫn có thể đã thay đổi hoặc bạn gõ nhầm. Không có dữ liệu kiểm duyệt nào bị ảnh hưởng.
      </p>
      <a className="av2-btn av2-btn-dark" href="/">Về trang quản trị</a>
    </section>
  )
}
