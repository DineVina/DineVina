import { useState } from 'react'
import type { FormEvent } from 'react'
import {
  AuthBanner,
  AuthField,
  AuthSplitLayout,
  authIcons,
  hasErrors,
  validateEmail,
  validatePasswordPresent,
} from '@dinevina/shared'
import type { AuthPerk, FieldErrors } from '@dinevina/shared'
import { signInAdmin } from './adminAuth'
import type { AdminSession } from './adminAuth'

const PERKS: AuthPerk[] = [
  { icon: authIcons.storeLarge, text: 'Duyệt hồ sơ đối tác trước khi lên DineVina' },
  { icon: authIcons.badgePercent, text: 'Kiểm duyệt ưu đãi và nội dung nhà hàng' },
  { icon: authIcons.flag, text: 'Tra cứu lịch sử đặt bàn & tiệc (chỉ đọc)' },
  { icon: authIcons.fileText, text: 'Nhật ký thao tác, truy vết mọi quyết định' },
]

export default function AdminSignInPage({ onSignedIn }: { onSignedIn: (session: AdminSession) => void }) {
  const [errors, setErrors] = useState<FieldErrors<'email' | 'password'>>({})
  const [failure, setFailure] = useState<'rejected' | 'unavailable' | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email') ?? '')
    const password = String(form.get('password') ?? '')
    const next = { email: validateEmail(email), password: validatePasswordPresent(password) }
    setErrors(next)
    setFailure(null)
    if (hasErrors(next) || busy) return
    setBusy(true)
    const result = await signInAdmin(email, password)
    setBusy(false)
    if (result.ok) onSignedIn(result.session)
    else setFailure(result.reason)
  }

  return (
    <AuthSplitLayout
      overline="DineVina Admin Console"
      title="Kiểm duyệt minh bạch."
      emphasis="Vận hành an tâm."
      description="Không gian nội bộ để duyệt hồ sơ nhà hàng, kiểm duyệt ưu đãi/nội dung và tra cứu hỗ trợ. Mọi thao tác đều được ghi nhật ký."
      perks={PERKS}
      footer={{ kind: 'url', text: `${window.location.host}/login/admin` }}
    >
      <form className="auth-card is-elevated" onSubmit={submit} noValidate>
        <p className="auth-pill">Admin Console</p>
        <div className="auth-card-head">
          <h2>Đăng nhập quản trị</h2>
          <p className="auth-muted">Chỉ tài khoản có vai trò quản trị viên mới truy cập được. Mọi quyết định kiểm duyệt đều được ghi nhật ký.</p>
        </div>
        {failure === 'rejected' && (
          <AuthBanner tone="error" title="Không thể đăng nhập">
            Email hoặc mật khẩu không đúng, hoặc tài khoản không có quyền quản trị. Vì lý do bảo mật, hệ thống không cho biết cụ thể.
          </AuthBanner>
        )}
        {failure === 'unavailable' && (
          <AuthBanner tone="error" title="Hệ thống đang bận">Không kết nối được dịch vụ đăng nhập, vui lòng thử lại sau ít phút.</AuthBanner>
        )}
        <AuthField label="Email quản trị" name="email" type="email" autoComplete="username" placeholder="admin@dinevina.vn" error={errors.email} />
        <AuthField label="Mật khẩu" name="password" type="password" autoComplete="current-password" error={errors.password} />
        <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Đang đăng nhập…' : 'Đăng nhập'}</button>
        <p className="auth-caption">Tài khoản khách hàng hoặc đối tác không đăng nhập được tại đây.</p>
        {failure === 'rejected' && <p className="auth-caption">Sau 5 lần sai liên tiếp, tài khoản bị khóa tạm 15 phút.</p>}
      </form>
    </AuthSplitLayout>
  )
}
