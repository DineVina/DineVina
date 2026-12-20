import { useState } from 'react'
import type { FormEvent } from 'react'
import { ReservationDialog, createAuthSession, demoCustomerId, getPortalUrl } from '@dinevina/shared'

type UserPreferences = {
  cuisine: string
  district: string
  budget: string
  party: string
}

const DEFAULT_PREFS: UserPreferences = {
  cuisine: 'Món Việt',
  district: 'Quận 1',
  budget: '150K – 300K',
  party: '2 người',
}

function loadPrefs(user: string): UserPreferences {
  try {
    const raw = window.localStorage.getItem(`dinevina:prefs:${user.toLowerCase()}`)
    if (!raw) return DEFAULT_PREFS
    return { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<UserPreferences>) }
  } catch {
    return DEFAULT_PREFS
  }
}

export default function AccountModal({
  user,
  onClose,
  onLogin,
  onLogout,
}: {
  user: string
  onClose: () => void
  onLogin: (name: string, email: string, customerId: string) => void
  onLogout: () => void
}) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [prefs, setPrefs] = useState<UserPreferences>(() => loadPrefs(user))
  const [saved, setSaved] = useState(false)
  const [authError, setAuthError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (user) {
    const savePrefs = () => {
      try {
        window.localStorage.setItem(`dinevina:prefs:${user.toLowerCase()}`, JSON.stringify(prefs))
      } catch {
        // Ignore restricted storage
      }
      setSaved(true)
    }

    return (
      <ReservationDialog label="Hồ sơ & sở thích" className="feature-modal compact-modal" onClose={onClose}>
        <div className="feature-modal-header">
          <p className="eyebrow">Hồ sơ & sở thích</p>
          <h2>Xin chào, {user}</h2>
          <p>Lưu sở thích để nhận gợi ý nhà hàng phù hợp hơn.</p>
        </div>
        <div className="feature-form">
          <div className="form-grid">
            <label>
              Ẩm thực yêu thích
              <select value={prefs.cuisine} onChange={(e) => { setPrefs({ ...prefs, cuisine: e.target.value }); setSaved(false) }}>
                <option>Món Việt</option>
                <option>Món Nhật</option>
                <option>Hải sản</option>
                <option>Món chay</option>
              </select>
            </label>
            <label>
              Khu vực thường chọn
              <select value={prefs.district} onChange={(e) => { setPrefs({ ...prefs, district: e.target.value }); setSaved(false) }}>
                <option>Quận 1</option>
                <option>Quận 3</option>
                <option>Quận 7</option>
              </select>
            </label>
            <label>
              Ngân sách/người
              <select value={prefs.budget} onChange={(e) => { setPrefs({ ...prefs, budget: e.target.value }); setSaved(false) }}>
                <option>150K – 300K</option>
                <option>300K – 500K</option>
                <option>Trên 500K</option>
              </select>
            </label>
            <label>
              Quy mô nhóm
              <select value={prefs.party} onChange={(e) => { setPrefs({ ...prefs, party: e.target.value }); setSaved(false) }}>
                <option>2 người</option>
                <option>4–6 người</option>
                <option>8+ người</option>
              </select>
            </label>
          </div>
          {saved && <p className="success-note" role="status">✓ Đã lưu hồ sơ và sở thích.</p>}
          <div className="modal-action-row">
            <button type="button" className="outline-button" onClick={onLogout}>Đăng xuất</button>
            <button type="button" className="primary-button" onClick={savePrefs}>Lưu thay đổi</button>
          </div>
        </div>
      </ReservationDialog>
    )
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting) return
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email')).trim()
    const name = String(form.get('name') ?? '').trim() || email.split('@')[0]
    const nextId = demoCustomerId(email)
    setSubmitting(true)
    setAuthError('')
    try {
      await createAuthSession({ user_id: nextId, role: 'customer' })
    } catch (err) {
      if (!(err instanceof TypeError)) {
        setAuthError(err instanceof Error ? err.message : 'Không thể đăng nhập tài khoản.')
        setSubmitting(false)
        return
      }
      // Offline/network fallback when UI runs without reachable API
    }
    setSubmitting(false)
    onLogin(name, email, nextId)
    onClose()
  }

  return (
    <ReservationDialog label="DineVina Passport" className="feature-modal compact-modal" onClose={onClose}>
      <div className="feature-modal-header">
        <p className="eyebrow">DineVina Passport · Thực khách</p>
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
        {authError && <p className="reservation-error" role="alert">{authError}</p>}
        <button className="primary-button full" type="submit" disabled={submitting}>
          {mode === 'login' ? 'Đăng nhập bản demo' : 'Tạo tài khoản'}
        </button>
        <a className="text-button" href={getPortalUrl('partner')}>
          Bạn là đối tác nhà hàng? Chuyển sang Cổng đối tác →
        </a>
      </form>
    </ReservationDialog>
  )
}
