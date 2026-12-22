import { Suspense, lazy, useEffect, useState } from 'react'
import {
  DEFAULT_PAGE_SIZE,
  FALLBACK_DEMO_VENUES,
  PortalHeader,
  SiteFooter,
  apiFetch,
  StatusScreen,
  clearAuthSession,
  getAuthSession,
} from '@dinevina/shared'
import type { ApiVenueSummary, StaffVenueOption } from '@dinevina/shared'
import AdminSignInPage from './auth/AdminSignInPage'

const AdminReservations = lazy(() => import('./AdminReservations'))
const AdminVenues = lazy(() => import('./AdminVenues'))
const AdminPromotions = lazy(() => import('./AdminPromotions'))
const AdminEvents = lazy(() => import('./AdminEvents'))

type AdminSessionState = {
  userId: string
  displayName: string
}

export default function App() {
  const [session, setSession] = useState<AdminSessionState | null>(null)
  const [restoring, setRestoring] = useState(true)
  const [tab, setTab] = useState<'reservations' | 'events' | 'venues' | 'promotions'>('reservations')
  const [venues, setVenues] = useState<StaffVenueOption[]>(FALLBACK_DEMO_VENUES)


  useEffect(() => {
    const controller = new AbortController()
    apiFetch(`/api/venues?page_size=${DEFAULT_PAGE_SIZE}`, { signal: controller.signal })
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
          setSession({ userId: active.user_id, displayName: active.full_name || active.user_id })
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setRestoring(false)
      })

    return () => controller.abort()
  }, [])

  async function handleSignOut() {
    await clearAuthSession()
    setSession(null)
  }

  const isUnknownPath = !['', '/login/admin'].includes(window.location.pathname.replace(/\/$/, ''))

  if (!restoring && !session) {
    return <AdminSignInPage onSignedIn={setSession} />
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
        ) : !session ? null : isUnknownPath ? (
          <StatusScreen
            code="404 · Không tìm thấy trang"
            icon="none"
            title="Trang này không tồn tại trong trang quản trị"
            path={`dinevina.vn${window.location.pathname}`}
            actions={<a className="auth-submit" href="/">Về trang quản trị</a>}
          >
            Đường dẫn có thể đã thay đổi hoặc bạn gõ nhầm. Không có dữ liệu kiểm duyệt nào bị ảnh hưởng.
          </StatusScreen>
        ) : (
          <>
            <section className="portal-hero" aria-label="Tổng quan quản trị">
              <div>
                <p className="eyebrow">DineVina · Giám sát & hỗ trợ</p>
                <h1>Kiểm duyệt nền tảng</h1>
                <p>Tra cứu đặt bàn liên nhà hàng, duyệt khuyến mãi đối tác (F8) và xác minh phân quyền RBAC.</p>
              </div>
              <div className="portal-tabs" role="tablist" aria-label="Phân hệ quản trị">
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'reservations'}
                  className={tab === 'reservations' ? 'active' : ''}
                  onClick={() => setTab('reservations')}
                >
                  Hỗ trợ đặt bàn
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'events'}
                  className={tab === 'events' ? 'active' : ''}
                  onClick={() => setTab('events')}
                >
                  Yêu cầu tiệc
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'venues'}
                  className={tab === 'venues' ? 'active' : ''}
                  onClick={() => setTab('venues')}
                >
                  Duyệt nhà hàng
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'promotions'}
                  className={tab === 'promotions' ? 'active' : ''}
                  onClick={() => setTab('promotions')}
                >
                  Duyệt khuyến mãi
                </button>
              </div>
            </section>

            <section className="portal-surface">
              <Suspense fallback={<p className="staff-empty" role="status">Đang tải không gian quản trị…</p>}>
                {tab === 'reservations' ? (
                  <AdminReservations
                    adminName={session.displayName}
                    initialAdminId={session.userId}
                    venues={venues}
                  />
                ) : tab === 'events' ? (
                  <AdminEvents venues={venues} />
                ) : tab === 'venues' ? (
                  <AdminVenues
                    adminName={session.displayName}
                    adminId={session.userId}
                  />
                ) : (
                  <AdminPromotions
                    adminName={session.displayName}
                    adminId={session.userId}
                    venues={venues}
                  />
                )}
              </Suspense>
            </section>
          </>
        )}
      </main>

      <SiteFooter portal="admin" />
    </div>
  )
}
