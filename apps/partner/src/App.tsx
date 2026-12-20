import { FormEvent, Suspense, lazy, useEffect, useState } from 'react'
import {
  FALLBACK_DEMO_VENUES,
  PortalHeader,
  SiteFooter,
  apiFetch,
  clearAuthSession,
  createAuthSession,
  fetchPartnerVenues,
  getAuthSession,
} from '@dinevina/shared'
import type { ApiVenueSummary, PartnerActor, StaffVenueOption } from '@dinevina/shared'

const PartnerEvents = lazy(() => import('./PartnerEvents'))
const PartnerReservations = lazy(() => import('./PartnerReservations'))
const PartnerOnboarding = lazy(() => import('./PartnerOnboarding'))
const PartnerMenu = lazy(() => import('./PartnerMenu'))
const PartnerF7Panel = lazy(() => import('./PartnerF7Panel'))
const PartnerPromotions = lazy(() => import('./PartnerPromotions'))

type PartnerSessionState = {
  userId: string
  displayName: string
  venueIds: string[]
}

export default function App() {
  const [session, setSession] = useState<PartnerSessionState | null>(null)
  const [restoring, setRestoring] = useState(true)
  const [tab, setTab] = useState<'queue' | 'onboarding' | 'menu' | 'f7' | 'promotions' | 'events'>('queue')
  const [venues, setVenues] = useState<StaffVenueOption[]>(FALLBACK_DEMO_VENUES)

  const [staffIdInput, setStaffIdInput] = useState('partner-demo')
  const [nameInput, setNameInput] = useState('Nhân viên đối tác')
  const [selectedVenues, setSelectedVenues] = useState<string[]>(['v-hcmc-001', 'v-hcmc-002'])
  const [authError, setAuthError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [notice, setNotice] = useState('')
  const [venueReloadTick, setVenueReloadTick] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    apiFetch('/api/venues?page_size=50', { signal: controller.signal })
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
        setVenues((previous) => {
          const merged = new Map(previous.map((venue) => [venue.id, venue]))
          for (const item of items) merged.set(item.id, { id: item.id, name: item.latest_revision.name })
          return [...merged.values()]
        })
      }).catch(() => {})
    return () => controller.abort()
  }, [session?.userId, session?.venueIds, venueReloadTick])

  useEffect(() => {
    const controller = new AbortController()
    getAuthSession(controller.signal)
      .then((active) => {
        if (!controller.signal.aborted && active && active.role === 'partner_staff') {
          setSession({
            userId: active.user_id,
            displayName: active.user_id,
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

  function toggleVenueSelection(venueId: string) {
    setSelectedVenues((prev) =>
      prev.includes(venueId) ? prev.filter((id) => id !== venueId) : [...prev, venueId],
    )
  }

  async function handleSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const cleanId = staffIdInput.trim()
    if (!cleanId) {
      setAuthError('Vui lòng nhập mã nhân viên đối tác.')
      return
    }
    setSubmitting(true)
    setAuthError('')
    try {
      const created = await createAuthSession({
        user_id: cleanId,
        role: 'partner_staff',
        venue_ids: selectedVenues,
      })
      const active = await getAuthSession()
      setSession({
        userId: created.user_id,
        displayName: nameInput.trim() || created.user_id,
        venueIds: active?.role === 'partner_staff' ? active.owned_venue_ids : created.owned_venue_ids,
      })
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Không thể đăng nhập cổng đối tác.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleSignOut() {
    await clearAuthSession()
    setSession(null)
    setNotice('')
  }

  async function handleActorScopeUpdate(nextActor: PartnerActor) {
    const cleanId = nextActor.userId.trim()
    if (!cleanId) return
    try {
      const updated = await createAuthSession({
        user_id: cleanId,
        role: 'partner_staff',
        venue_ids: nextActor.venueIds,
      })
      setSession((prev) => ({
        userId: updated.user_id,
        displayName: prev?.displayName || updated.user_id,
        venueIds: updated.owned_venue_ids,
      }))
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Không cập nhật được phạm vi phân quyền.')
    }
  }

  const actor: PartnerActor | null = session
    ? { userId: session.userId, venueIds: session.venueIds }
    : null

  return (
    <div className="portal-shell">
      <PortalHeader
        portal="partner"
        badge="Partner Portal"
        userLabel={session ? `${session.displayName} (${session.userId})` : undefined}
        onSignOut={session ? () => void handleSignOut() : undefined}
      />

      <main className="portal-main">
        {restoring ? (
          <div className="portal-surface">
            <p className="staff-empty" role="status">Đang kiểm tra phiên đăng nhập đối tác…</p>
          </div>
        ) : !actor || !session ? (
          <form className="portal-login-card feature-form" onSubmit={handleSignIn}>
            <p className="eyebrow">DineVina Partner · Xác thực vai trò</p>
            <h1>Đăng nhập Cổng đối tác</h1>
            <p>Cổng riêng cho nhân viên và quản lý nhà hàng trên domain độc lập.</p>
            <label>
              Tên hiển thị
              <input value={nameInput} onChange={(e) => setNameInput(e.target.value)} required />
            </label>
            <label>
              Mã nhân viên đối tác
              <input value={staffIdInput} onChange={(e) => setStaffIdInput(e.target.value)} required placeholder="partner-demo" />
            </label>
            <div>
              <span className="field-label">Nhà hàng được phân quyền</span>
              <div className="portal-venue-checks">
                {venues.map((venue) => (
                  <label key={venue.id}>
                    <input
                      type="checkbox"
                      checked={selectedVenues.includes(venue.id)}
                      onChange={() => toggleVenueSelection(venue.id)}
                    />
                    <span>{venue.name} (<code>{venue.id}</code>)</span>
                  </label>
                ))}
              </div>
            </div>
            {authError && <p className="reservation-error" role="alert">{authError}</p>}
            <button type="submit" className="primary-button full" disabled={submitting}>
              {submitting ? 'Đang tạo phiên…' : 'Đăng nhập cổng đối tác'}
            </button>
          </form>
        ) : (
          <>
            <section className="portal-hero" aria-label="Điều hướng vận hành đối tác">
              <div>
                <p className="eyebrow">DineVina Partner · Quản lý vận hành</p>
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
                <button type="button" role="tab" aria-selected={tab === 'events'} className={tab === 'events' ? 'active' : ''} onClick={() => setTab('events')}>Yêu cầu tiệc</button>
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
                    venues={venues}
                    onActorChange={(next) => void handleActorScopeUpdate(next)}
                    onNotify={(title, msg) => setNotice(`${title}: ${msg}`)}
                  />
                ) : tab === 'events' ? (
                  <PartnerEvents />
                ) : tab === 'onboarding' ? (
                  <PartnerOnboarding
                    actor={actor}
                    onVenuesChanged={() => setVenueReloadTick((v) => v + 1)}
                    onNotify={(title, msg) => setNotice(`${title}: ${msg}`)}
                  />
                ) : tab === 'menu' ? (
                  <PartnerMenu
                    actor={actor}
                    venues={venues}
                    onNotify={(title, msg) => setNotice(`${title}: ${msg}`)}
                  />
                ) : tab === 'f7' ? (
                  <PartnerF7Panel
                    actor={actor}
                    venues={venues}
                    onBackToQueue={() => setTab('queue')}
                  />
                ) : (
                  <PartnerPromotions
                    actor={actor}
                    venues={venues}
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
