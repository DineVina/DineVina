import { useState } from 'react'
import type { FormEvent } from 'react'
import ReservationDialog from './ReservationDialog'
import type { UserRole } from './venueTypes'

export default function AccountModal({
  user,
  role,
  onClose,
  onLogin,
  onLogout,
  onRoleChange,
}: {
  user: string
  role: UserRole
  onClose: () => void
  onLogin: (name: string, role: UserRole, email: string) => void
  onLogout: () => void
  onRoleChange: (role: UserRole) => void
}) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [saved, setSaved] = useState(false)

  if (user) {
    return (
      <ReservationDialog label="Hồ sơ & sở thích" className="feature-modal compact-modal" onClose={onClose}>
        <div className="feature-modal-header">
          <p className="eyebrow">Hồ sơ & sở thích</p>
          <h2>Xin chào, {user}</h2>
          <p>Chọn vai trò demo và lưu sở thích để nhận gợi ý phù hợp hơn.</p>
        </div>
        <div className="feature-form">
          <div>
            <span className="field-label">Vai trò đang dùng</span>
            <div className="role-switch" role="group" aria-label="Vai trò đang dùng">
              {(['customer', 'partner', 'admin'] as UserRole[]).map((item) => (
                <button
                  type="button"
                  className={role === item ? 'active' : ''}
                  aria-pressed={role === item}
                  key={item}
                  onClick={() => onRoleChange(item)}
                >
                  {item === 'customer' ? 'Thực khách' : item === 'partner' ? 'Đối tác' : 'Quản trị'}
                </button>
              ))}
            </div>
          </div>
          <div className="form-grid">
            <label>
              Ẩm thực yêu thích
              <select>
                <option>Món Việt</option>
                <option>Món Nhật</option>
                <option>Hải sản</option>
                <option>Món chay</option>
              </select>
            </label>
            <label>
              Khu vực thường chọn
              <select>
                <option>Quận 1</option>
                <option>Quận 3</option>
                <option>Quận 7</option>
              </select>
            </label>
            <label>
              Ngân sách/người
              <select>
                <option>150K – 300K</option>
                <option>300K – 500K</option>
                <option>Trên 500K</option>
              </select>
            </label>
            <label>
              Quy mô nhóm
              <select>
                <option>2 người</option>
                <option>4–6 người</option>
                <option>8+ người</option>
              </select>
            </label>
          </div>
          {saved && <p className="success-note" role="status">✓ Đã lưu hồ sơ và sở thích.</p>}
          <div className="modal-action-row">
            <button type="button" className="outline-button" onClick={onLogout}>Đăng xuất</button>
            <button type="button" className="primary-button" onClick={() => setSaved(true)}>Lưu thay đổi</button>
          </div>
        </div>
      </ReservationDialog>
    )
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email')).trim()
    const name = String(form.get('name') ?? '').trim() || email.split('@')[0]
    onLogin(name, String(form.get('role')) as UserRole, email)
    onClose()
  }

  return (
    <ReservationDialog label="DineVina Passport" className="feature-modal compact-modal" onClose={onClose}>
      <div className="feature-modal-header">
        <p className="eyebrow">DineVina Passport</p>
        <h2>{mode === 'login' ? 'Đăng nhập để quản lý hành trình' : 'Tạo tài khoản DineVina'}</h2>
      </div>
      <div className="modal-tabs" role="tablist" aria-label="Chế độ tài khoản">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'login'}
          className={mode === 'login' ? 'active' : ''}
          onClick={() => setMode('login')}
        >
          Đăng nhập
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'register'}
          className={mode === 'register' ? 'active' : ''}
          onClick={() => setMode('register')}
        >
          Đăng ký
        </button>
      </div>
      <form className="feature-form" onSubmit={submit}>
        {mode === 'register' && (
          <label>
            Họ và tên
            <input name="name" required placeholder="Nguyễn Minh Anh" />
          </label>
        )}
        <label>
          Email
          <input name="email" type="email" required defaultValue="minhanh@dinevina.vn" />
        </label>
        <label>
          Mật khẩu
          <input type="password" required defaultValue="dinevina2026" />
        </label>
        <label>
          Trải nghiệm với vai trò
          <select name="role">
            <option value="customer">Thực khách</option>
            <option value="partner">Đối tác nhà hàng</option>
            <option value="admin">Quản trị viên</option>
          </select>
        </label>
        <button className="primary-button full" type="submit">
          {mode === 'login' ? 'Đăng nhập bản demo' : 'Tạo tài khoản'}
        </button>
        <button className="text-button" type="button">Quên mật khẩu? Nhận liên kết qua email</button>
      </form>
    </ReservationDialog>
  )
}
