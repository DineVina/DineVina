import { Suspense, lazy, useEffect, useState } from 'react'
import {
  DEFAULT_PAGE_SIZE,
  FALLBACK_DEMO_VENUES,
  apiFetch,
  clearAuthSession,
  fetchAdminPromotions,
  fetchAdminVenues,
  getAuthSession,
} from '@dinevina/shared'
import type { ApiVenueSummary, StaffVenueOption } from '@dinevina/shared'
import AdminSignInPage from './auth/AdminSignInPage'
import AdminSidebar, { ADMIN_TAB_LABELS, AdminIcon } from './AdminSidebar'
import type { AdminTab } from './AdminSidebar'
import AdminNotFound from './AdminNotFound'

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
  const [tab, setTab] = useState<AdminTab>('reservations')
  const [venues, setVenues] = useState<StaffVenueOption[]>(FALLBACK_DEMO_VENUES)
  const [counts, setCounts] = useState<Partial<Record<AdminTab, number>>>({})
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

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

  // Số hồ sơ / ưu đãi đang chờ duyệt hiển thị trên thanh bên; cập nhật lại mỗi lần đổi tab.
  useEffect(() => {
    if (!session) return
    const controller = new AbortController()
    const actor = { userId: session.userId }
    const query = { status: 'pending', page: 1, pageSize: 1 }
    Promise.allSettled([
      fetchAdminVenues(actor, query, controller.signal),
      fetchAdminPromotions(actor, query, controller.signal),
    ]).then(([venueRes, promoRes]) => {
      if (controller.signal.aborted) return
      setCounts({
        venues: venueRes.status === 'fulfilled' ? venueRes.value.pending_count : undefined,
        promotions: promoRes.status === 'fulfilled' ? promoRes.value.pending_count : undefined,
      })
    })
    return () => controller.abort()
  }, [session, tab])

  async function handleSignOut() {
    await clearAuthSession()
    setSession(null)
  }

  const isUnknownPath = !['', '/login/admin'].includes(window.location.pathname.replace(/\/$/, ''))

  if (!restoring && !session) {
    return <AdminSignInPage onSignedIn={setSession} />
  }

  if (restoring || !session) {
    return (
      <div className="av2-loading" role="status">
        <span className="av2-logo-mark" aria-hidden="true">D</span>
        <span className="av2-spinner" aria-hidden="true" />
        <p>Đang kiểm tra phiên quản trị…</p>
      </div>
    )
  }

  const pageTitle = isUnknownPath ? 'Không tìm thấy trang' : ADMIN_TAB_LABELS[tab]
  const pagePath = `${window.location.host}${window.location.pathname}`

  return (
    <div className={`av2-shell${collapsed ? ' is-collapsed' : ''}`}>
      <AdminSidebar
        tab={isUnknownPath ? null : tab}
        onSelect={(next) => {
          if (isUnknownPath) {
            window.location.assign('/')
            return
          }
          setTab(next)
        }}
        counts={counts}
        collapsed={collapsed}
        onToggleCollapsed={() => setCollapsed((value) => !value)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        displayName={session.displayName}
        userId={session.userId}
        onSignOut={() => void handleSignOut()}
      />
      {mobileOpen && (
        <button type="button" className="av2-scrim" aria-label="Đóng thanh bên" onClick={() => setMobileOpen(false)} />
      )}

      <div className="av2-main">
        <header className="av2-topbar">
          <button
            type="button"
            className="av2-menu"
            aria-label="Mở thanh bên"
            aria-controls="admin-sidebar"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen(true)}
          >
            <AdminIcon name="menu" />
          </button>
          <div className="av2-topbar-heading">
            <p>{isUnknownPath ? pagePath : `${pagePath} · ${pageTitle}`}</p>
            <h1>{pageTitle}</h1>
          </div>
        </header>

        <main className="av2-content">
          {isUnknownPath ? (
            <AdminNotFound path={pagePath} />
          ) : (
            <Suspense fallback={<p className="av2-empty" role="status">Đang tải không gian quản trị…</p>}>
              {tab === 'reservations' ? (
                <AdminReservations
                  adminName={session.displayName}
                  initialAdminId={session.userId}
                  venues={venues}
                />
              ) : tab === 'events' ? (
                <AdminEvents venues={venues} />
              ) : tab === 'venues' ? (
                <AdminVenues adminId={session.userId} />
              ) : (
                <AdminPromotions adminId={session.userId} venues={venues} />
              )}
            </Suspense>
          )}
        </main>
      </div>
    </div>
  )
}
