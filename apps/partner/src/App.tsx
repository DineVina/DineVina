import { Suspense, lazy, useEffect, useMemo, useState } from 'react'
import {
  MAX_PAGE_SIZE,
  FALLBACK_DEMO_VENUES,
  PortalHeader,
  SiteFooter,
  apiFetch,
  StatusScreen,
  clearAuthSession,
  getAuthSession,
  fetchPartnerVenues,
} from '@dinevina/shared'
import type { ApiVenueSummary, PartnerActor, StaffVenueOption } from '@dinevina/shared'
import PartnerAuthPage from './auth/PartnerAuthPage'

const PartnerReservations = lazy(() => import('./PartnerReservations'))
const PartnerOnboarding = lazy(() => import('./PartnerOnboarding'))
const PartnerMenu = lazy(() => import('./PartnerMenu'))
const PartnerF7Panel = lazy(() => import('./PartnerF7Panel'))
const PartnerPromotions = lazy(() => import('./PartnerPromotions'))
const PartnerEvents = lazy(() => import('./PartnerEvents'))

type PartnerSessionState = {
  userId: string
  displayName: string
  venueIds: string[]
}

export default function App() {
  const [session, setSession] = useState<PartnerSessionState | null>(null)
  const [restoring, setRestoring] = useState(true)
  const [tab, setTab] = useState<'queue' | 'onboarding' | 'menu' | 'f7' | 'events' | 'promotions'>('queue')
  const [venues, setVenues] = useState<StaffVenueOption[]>(FALLBACK_DEMO_VENUES)
  const [managedVenues, setManagedVenues] = useState<StaffVenueOption[]>([])
  const venueOptions = useMemo(() => {
    const merged = new Map(venues.map((venue) => [venue.id, venue]))
    for (const venue of managedVenues) merged.set(venue.id, venue)
    return [...merged.values()]
  }, [venues, managedVenues])

  const [notice, setNotice] = useState('')
  const [venueReloadTick, setVenueReloadTick] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    apiFetch(`/api/venues?page_size=${MAX_PAGE_SIZE}`, { signal: controller.signal })
      .then((res) => (res.ok ? (res.json() as Promise<{ items: ApiVenueSummary[] }>) : null))
      .then((data) => {
        if (!controller.signal.aborted && data?.items?.length) {
          const priority = ['v-hcmc-001', 'v-hcmc-002', 'v-hcmc-003']
          const mapped = data.items
            .filter((v) => v.sample_label !== 'F5 branch selection demo')
            .map((v) => ({ id: v.id, name: v.name }))
            .sort((a, b) => {
              const pa = priority.indexOf(a.id)
              const pb = priority.indexOf(b.id)
              if (pa !== -1 || pb !== -1) {
                return (pa === -1 ? 999 : pa) - (pb === -1 ? 999 : pb)
              }
              return a.name.localeCompare(b.name, 'vi')
            })
          setVenues(mapped)
        }
      })
      .catch(() => {})
    return () => controller.abort()
  }, [venueReloadTick])

  useEffect(() => {
    const controller = new AbortController()
    getAuthSession(controller.signal)
      .then((active) => {
        if (!controller.signal.aborted && active && active.role === 'partner_staff') {
          setSession({
            userId: active.user_id,
            displayName: active.full_name || active.user_id,
            venueIds: active.owned_venue_ids,
          })
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setRestoring(false)
      })

    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!session || venueReloadTick === 0) return
    const controller = new AbortController()
    getAuthSession(controller.signal).then((active) => {
      if (!controller.signal.aborted && active?.role === 'partner_staff') {
        setSession((previous) => previous ? { ...previous, venueIds: active.owned_venue_ids } : previous)
      }
    }).catch(() => {})
    return () => controller.abort()
  }, [venueReloadTick])

  useEffect(() => {
    if (!session) return
    const controller = new AbortController()
    fetchPartnerVenues({ userId: session.userId, venueIds: session.venueIds }, undefined, controller.signal)
      .then(({ items }) => {
        if (controller.signal.aborted) return
        setManagedVenues(items.map((item) => ({ id: item.id, name: item.latest_revision.name })))
      }).catch(() => {})
    return () => controller.abort()
  }, [session?.userId, session?.venueIds, venueReloadTick])

  async function handleSignOut() {
    await clearAuthSession()
    setSession(null)
    setManagedVenues([])
    setNotice('')
  }

  const isUnknownPath = !['', '/login/business'].includes(window.location.pathname.replace(/\/$/, ''))
  const actor: PartnerActor | null = session
    ? { userId: session.userId, venueIds: session.venueIds }
    : null

  if (!restoring && !session) {
    return <PartnerAuthPage onSignedIn={(signedIn) => { setSession(signedIn); setNotice('') }} />
  }

  return (
    <div className="portal-shell">
      <PortalHeader
        portal="partner"
        badge="Cổng đối tác"
        userLabel={session ? `${session.displayName} (${session.userId})` : undefined}
        onSignOut={session ? () => void handleSignOut() : undefined}
      />

      <main className="portal-main">
        {restoring ? (
          <div className="portal-surface">
            <p className="staff-empty" role="status">Đang kiểm tra phiên đăng nhập đối tác…</p>
          </div>
        ) : !actor || !session ? null : isUnknownPath ? (
          <StatusScreen
            code="404 · Không tìm thấy trang"
            icon="none"
            title="Trang này không tồn tại trong Cổng đối tác"
            path={`dinevina.vn${window.location.pathname}`}
            actions={<a className="auth-submit" href="/">Về Tổng quan</a>}
          >
            Đường dẫn có thể đã thay đổi hoặc bạn gõ nhầm. Dữ liệu nhà hàng của bạn không bị ảnh hưởng.
          </StatusScreen>
        ) : (
          <>
            <section className="portal-hero" aria-label="Điều hướng vận hành đối tác">
              <div>
                <p className="eyebrow">DineVina · Quản lý vận hành</p>
                <h1>Điều phối vận hành nhà hàng</h1>
                <p>Xử lý hàng chờ đặt bàn (F5), quản lý thực đơn nhà hàng (F4), cấu hình giờ mở cửa, sức chứa và khung giờ khóa (F7).</p>
              </div>
              <div className="portal-tabs" role="tablist" aria-label="Phân hệ đối tác">
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'queue'}
                  className={tab === 'queue' ? 'active' : ''}
                  onClick={() => setTab('queue')}
                >
                  Xử lý đặt bàn
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'onboarding'}
                  className={tab === 'onboarding' ? 'active' : ''}
                  onClick={() => setTab('onboarding')}
                >
                  Hồ sơ nhà hàng
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'menu'}
                  className={tab === 'menu' ? 'active' : ''}
                  onClick={() => setTab('menu')}
                >
                  Quản lý menu
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'f7'}
                  className={tab === 'f7' ? 'active' : ''}
                  onClick={() => setTab('f7')}
                >
                  Lịch mở cửa & Tổng quan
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
                  aria-selected={tab === 'promotions'}
                  className={tab === 'promotions' ? 'active' : ''}
                  onClick={() => setTab('promotions')}
                >
                  Khuyến mãi
                </button>
              </div>
            </section>

            {notice && <div className="workspace-message" role="status">{notice}</div>}

            <section className="portal-surface">
              <Suspense fallback={<p className="staff-empty" role="status">Đang tải không gian vận hành…</p>}>
                {tab === 'queue' ? (
                  <PartnerReservations
                    staffName={session.displayName}
                    initialActor={actor}
                    venues={venueOptions}
                    onNotify={(title, msg) => setNotice(`${title}: ${msg}`)}
                  />
                ) : tab === 'onboarding' ? (
                  <PartnerOnboarding
                    actor={actor}
                    onVenuesChanged={() => setVenueReloadTick((v) => v + 1)}
                    onNotify={(title, msg) => setNotice(`${title}: ${msg}`)}
                  />
                ) : tab === 'menu' ? (
                  <PartnerMenu
                    actor={actor}
                    venues={venueOptions}
                    onNotify={(title, msg) => setNotice(`${title}: ${msg}`)}
                  />
                ) : tab === 'f7' ? (
                  <PartnerF7Panel
                    actor={actor}
                    venues={venueOptions}
                    onBackToQueue={() => setTab('queue')}
                  />
                ) : tab === 'events' ? (
                  <PartnerEvents
                    actor={actor}
                    venues={venueOptions}
                    onNotify={(title, msg) => setNotice(`${title}: ${msg}`)}
                  />
                ) : (
                  <PartnerPromotions
                    actor={actor}
                    venues={venueOptions}
                    onNotify={(title, msg) => setNotice(`${title}: ${msg}`)}
                  />
                )}
              </Suspense>
            </section>
          </>
        )}
      </main>

      <SiteFooter />
    </div>
  )
}
