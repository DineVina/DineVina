import { FormEvent, Suspense, lazy, useEffect, useState } from 'react'
import {
  FALLBACK_DEMO_VENUES,
  PortalHeader,
  SiteFooter,
  apiFetch,
  clearAuthSession,
  createAuthSession,
  getAuthSession,
} from '@dinevina/shared'
import type { ApiVenueSummary, StaffVenueOption } from '@dinevina/shared'

const AdminReservations = lazy(() => import('./AdminReservations'))

type AdminSessionState = {
  userId: string
  displayName: string
}

export default function App() {
  const [session, setSession] = useState<AdminSessionState | null>(null)
  const [restoring, setRestoring] = useState(true)
  const [venues, setVenues] = useState<StaffVenueOption[]>(FALLBACK_DEMO_VENUES)

  const [adminIdInput, setAdminIdInput] = useState('admin-001')
  const [nameInput, setNameInput] = useState('Quản trị viên DineVina')
  const [authError, setAuthError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    apiFetch('/api/venues?page_size=20', { signal: controller.signal })
      .then((res) => (res.ok ? (res.json() as Promise<{ items: ApiVenueSummary[] }>) : null))
      .then((data) => {
        if (!controller.signal.aborted && data?.items?.length) {
          setVenues(
            data.items
              .filter((v) => v.sample_label !== 'F5 branch selection demo')
              .map((v) => ({ id: v.id, name: v.name })),
          )
        }
      })
      .catch(() => {})

    getAuthSession(controller.signal)
      .then((active) => {
        if (!controller.signal.aborted && active && active.role === 'administrator') {
          setSession({ userId: active.user_id, displayName: active.user_id })
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setRestoring(false)
      })

    return () => controller.abort()
  }, [])

  async function handleSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const cleanId = adminIdInput.trim()
    if (!cleanId) {
      setAuthError('Vui lòng nhập mã quản trị viên.')
      return
    }
    setSubmitting(true)
    setAuthError('')
    try {
      const created = await createAuthSession({ user_id: cleanId, role: 'administrator' })
      setSession({
        userId: created.user_id,
        displayName: nameInput.trim() || created.user_id,
      })
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Không thể đăng nhập cổng quản trị.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleSignOut() {
    await clearAuthSession()
    setSession(null)
  }

  return (
    <div className="portal-shell">
      <PortalHeader
        portal="admin"
        badge="Admin Portal"
        userLabel={session ? `${session.displayName} (${session.userId})` : undefined}
        onSignOut={session ? () => void handleSignOut() : undefined}
      />

      <main className="portal-main">
        {restoring ? (
          <div className="portal-surface">
            <p className="staff-empty" role="status">Đang kiểm tra phiên quản trị…</p>
          </div>
        ) : !session ? (
          <form className="portal-login-card feature-form" onSubmit={handleSignIn}>
            <p className="eyebrow">DineVina Admin · Kiểm duyệt nền tảng</p>
            <h1>Đăng nhập Cổng quản trị</h1>
            <p>Cổng riêng cho quản trị viên trên subdomain tách biệt để tra cứu và kiểm toán toàn hệ thống.</p>
            <label>
              Tên hiển thị
              <input value={nameInput} onChange={(e) => setNameInput(e.target.value)} required />
            </label>
            <label>
              Mã quản trị viên
              <input value={adminIdInput} onChange={(e) => setAdminIdInput(e.target.value)} required placeholder="admin-001" />
            </label>
            {authError && <p className="reservation-error" role="alert">{authError}</p>}
            <button type="submit" className="primary-button full" disabled={submitting}>
              {submitting ? 'Đang tạo phiên…' : 'Đăng nhập cổng quản trị'}
            </button>
          </form>
        ) : (
          <>
            <section className="portal-hero" aria-label="Tổng quan quản trị">
              <div>
                <p className="eyebrow">DineVina Admin · Giám sát & hỗ trợ</p>
                <h1>Kiểm duyệt nền tảng</h1>
                <p>Tra cứu đặt bàn liên nhà hàng, kiểm tra nhật ký trạng thái bất biến và xác minh phân quyền RBAC.</p>
              </div>
            </section>

            <section className="portal-surface">
              <Suspense fallback={<p className="staff-empty" role="status">Đang tải bảng kiểm toán…</p>}>
                <AdminReservations
                  adminName={session.displayName}
                  initialAdminId={session.userId}
                  venues={venues}
                />
              </Suspense>
            </section>
          </>
        )}
      </main>

      <SiteFooter />
    </div>
  )
}
