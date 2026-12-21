/// <reference types="vite/client" />

import { FormEvent, Suspense, lazy, useEffect, useMemo, useState } from 'react'
import {
  SiteFooter,
  SiteHeader,
  apiFetch,
  bookingDateLabel,
  clearAuthSession,
  getAuthSession,
  getPortalUrl,
  mapSummaryToVenue,
  todayInVietnam,
} from '@dinevina/shared'
import type {
  ApiVenueSummary, NotificationItem, PublicPromotion,
  RecommendationF3Fallback, RecommendationItem, Venue,
} from '@dinevina/shared'
import AboutContent from './AboutContent'
import type { BookingCriteria } from './BookingModal'
import DiscoveryFilters from './DiscoveryFilters'
import HeroSection from './HeroSection'
import LivePromotionsSection from './LivePromotionsSection'
import { EventCtaSection, PartnerCtaSection, PromoCardsSection } from './PromoAndCtaSections'
import { NotificationPanel } from './QuickPanels'
import VenueCard from './VenueCard'
import { demoLocations } from './branchBookingDemo'
import {
  initialNotifications, promoToVenue, useRevealOnScroll,
} from './demoInitialData'
import { buildF3FallbackState } from './recommenderFallback'
import { CUISINE_CATEGORIES, buildActiveFilterChips } from './venueFilters'

const AccountModal = lazy(() => import('./AccountModal'))
const BookingFlow = lazy(() => import('./BookingFlow'))
const EventBookingModal = lazy(() => import('./EventBookingModal'))
const RecommenderModal = lazy(() => import('./RecommenderModal'))
const VenueDetailModal = lazy(() => import('./VenueDetailModal'))
const WorkspaceModal = lazy(() => import('./WorkspaceModal'))

function App() {
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [area, setArea] = useState('Tất cả khu vực')
  const [category, setCategory] = useState('Tất cả')
  const [amenity, setAmenity] = useState('Tất cả tiện ích')
  const [sort, setSort] = useState('Đánh giá cao')
  const [priceRange, setPriceRange] = useState('Giá trung bình')
  const [purpose, setPurpose] = useState('Phù hợp')
  const [offer, setOffer] = useState('Ưu đãi')
  const [privateRoom, setPrivateRoom] = useState('Phòng riêng')
  const [meal, setMeal] = useState('Bữa ăn hàng ngày')
  const [businessType, setBusinessType] = useState('Loại hình kinh doanh')
  const [serviceType, setServiceType] = useState('Kiểu phục vụ')
  const [advancedFiltersOpen, setAdvancedFiltersOpen] = useState(false)

  const [venuesData, setVenuesData] = useState<Venue[]>([])
  const [page, setPage] = useState(1)
  const [totalVenues, setTotalVenues] = useState(0)
  const [apiConnected, setApiConnected] = useState(false)
  const [loadingVenues, setLoadingVenues] = useState(true)
  const [venueReloadTick, setVenueReloadTick] = useState(0)

  const [selectedVenue, setSelectedVenue] = useState<(Venue & { id: string }) | null>(null)
  const [branchDemoOpen, setBranchDemoOpen] = useState(
    () => import.meta.env.DEV && new URLSearchParams(window.location.search).get('demo') === 'branches',
  )
  const activeBranchDemo = import.meta.env.DEV && branchDemoOpen
  const bookingVenue = activeBranchDemo ? demoLocations[0] : selectedVenue
  const [heroTime, setHeroTime] = useState('')
  const [bookingDiscovery, setBookingDiscovery] = useState<{ criteria: BookingCriteria; excludeVenueId?: string } | null>(null)
  const [detailVenue, setDetailVenue] = useState<Venue | null>(null)
  const [assistantOpen, setAssistantOpen] = useState(false)
  const [eventOpen, setEventOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const [workspaceOpen, setWorkspaceOpen] = useState(false)
  const [workspaceReservationId, setWorkspaceReservationId] = useState<string | null>(null)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [userName, setUserName] = useState('')
  const [customerId, setCustomerId] = useState('')
  const [restoringSession, setRestoringSession] = useState(true)
  const [notifications, setNotifications] = useState<NotificationItem[]>(initialNotifications)
  const isAboutPage = window.location.pathname.replace(/\/$/, '') === '/gioi-thieu'

  useEffect(() => {
    const controller = new AbortController()
    getAuthSession(controller.signal).then((session) => {
      if (!controller.signal.aborted && session?.role === 'customer') {
        setCustomerId(session.user_id)
        setUserName(session.full_name || session.user_id)
      }
    }).catch(() => {}).finally(() => {
      if (!controller.signal.aborted) setRestoringSession(false)
    })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query), 200)
    return () => window.clearTimeout(timer)
  }, [query])

  useEffect(() => {
    if (!notificationsOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setNotificationsOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [notificationsOpen])

  useEffect(() => {
    if (isAboutPage) {
      setLoadingVenues(false)
      return
    }
    const controller = new AbortController()
    const params = new URLSearchParams()

    const effectiveQ = debouncedQuery.trim() || (category === 'Đặt tiệc' ? 'tiệc' : category === 'Gia đình' ? 'gia đình' : '')
    if (effectiveQ) params.set('q', effectiveQ)
    if (area !== 'Tất cả khu vực') params.set('district', area)
    if (CUISINE_CATEGORIES.includes(category)) params.set('cuisine', category)

    if (priceRange === 'Dưới 200K') params.set('max_budget', '200000')
    else if (priceRange === '200K – 400K') {
      params.set('min_budget', '200000')
      params.set('max_budget', '400000')
    } else if (priceRange === 'Trên 400K') params.set('min_budget', '400000')

    if (amenity !== 'Tất cả tiện ích') params.set('amenity', amenity)
    if (privateRoom === 'Có phòng riêng') params.set('private_room', 'true')

    params.set('sort', sort === 'Giá thấp trước' ? 'price_asc' : 'rating')
    if (offer !== 'Ưu đãi') params.set('offer', offer === 'Có ưu đãi' ? 'any' : 'percent_15')
    if (bookingDiscovery?.criteria.partySize) params.set('party_size', String(bookingDiscovery.criteria.partySize))
    if (bookingDiscovery?.excludeVenueId) params.set('exclude_venue_id', bookingDiscovery.excludeVenueId)
    params.set('exclude_demo', 'true')
    params.set('page', String(page))
    params.set('page_size', '20')

    setLoadingVenues(true)
    apiFetch(`/api/venues?${params.toString()}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return response.json() as Promise<{ total: number; items: ApiVenueSummary[] }>
      })
      .then((data) => {
        if (controller.signal.aborted) return
        setVenuesData(data.items.map(mapSummaryToVenue))
        setTotalVenues(data.total)
        setApiConnected(true)
      })
      .catch(() => {
        if (controller.signal.aborted) return
        setVenuesData([])
        setApiConnected(false)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingVenues(false)
      })

    return () => controller.abort()
  }, [amenity, area, bookingDiscovery?.criteria.partySize, bookingDiscovery?.excludeVenueId, category, debouncedQuery, isAboutPage, offer, page, priceRange, privateRoom, sort, venueReloadTick])

  useEffect(() => { setPage(1) }, [amenity, area, bookingDiscovery?.criteria.partySize, bookingDiscovery?.excludeVenueId, category, debouncedQuery, offer, priceRange, privateRoom, sort])

  const filterState = useMemo(
    () => ({ area, category, priceRange, purpose, offer, privateRoom, meal, businessType, serviceType, amenity }),
    [amenity, area, businessType, category, meal, offer, priceRange, privateRoom, purpose, serviceType],
  )
  const filteredVenues = venuesData

  useRevealOnScroll(filteredVenues)

  const activeFilters = useMemo(() => buildActiveFilterChips(filterState), [filterState])
  const clearFilters = () => { setArea('Tất cả khu vực'); setCategory('Tất cả'); setAmenity('Tất cả tiện ích'); setPriceRange('Giá trung bình'); setPurpose('Phù hợp'); setOffer('Ưu đãi'); setPrivateRoom('Phòng riêng'); setMeal('Bữa ăn hàng ngày'); setBusinessType('Loại hình kinh doanh'); setServiceType('Kiểu phục vụ') }

  const unreadCount = notifications.filter((item) => !item.read).length
  const requireAccount = (action: () => void) => (userName ? action() : setAccountOpen(true))
  const addNotification = (title: string, message: string) => setNotifications((items) => [{ id: Date.now(), title, message, read: false }, ...items])
  const bookingVenues = bookingDiscovery?.excludeVenueId
    ? filteredVenues.filter((venue) => venue.id !== bookingDiscovery.excludeVenueId
      && (venue.maxCapacity === undefined || venue.maxCapacity >= bookingDiscovery.criteria.partySize))
    : filteredVenues

  function showRestaurants() {
    window.requestAnimationFrame(() => {
      const section = document.getElementById('restaurants')
      section?.focus({ preventScroll: true })
      section?.scrollIntoView()
    })
  }

  function findOtherVenue(criteria: BookingCriteria, venueId: string) {
    setSelectedVenue(null)
    setQuery('')
    setBookingDiscovery({ criteria, excludeVenueId: venueId })
    showRestaurants()
  }

  function findTable(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBookingDiscovery({ criteria: { date: todayInVietnam(), partySize: 2, preferredTime: heroTime } })
    showRestaurants()
  }

  const openBooking = (venue: Venue) => {
    if (typeof venue.id === 'string') setSelectedVenue({ ...venue, id: venue.id })
  }
  const bookFromRecommendation = (item: RecommendationItem, date: string, partySize: number) => {
    setAssistantOpen(false)
    setBookingDiscovery({ criteria: { date, partySize, preferredTime: item.recommended_slot } })
    openBooking(mapSummaryToVenue(item.venue))
  }
  const applyF3Fallback = (
    filters: RecommendationF3Fallback,
    criteria?: { date?: string; preferredTime?: string },
  ) => {
    const next = buildF3FallbackState(filters)
    setAssistantOpen(false)
    clearFilters()
    setQuery(next.q)
    setArea(next.area)
    setCategory(next.category)
    setPriceRange(next.priceRange)
    setAmenity(next.amenity)
    setBookingDiscovery({
      criteria: {
        date: criteria?.date || todayInVietnam(),
        partySize: next.partySize,
        preferredTime: criteria?.preferredTime ?? '',
      },
    })
    showRestaurants()
  }
  const openPromoVenue = (promo: PublicPromotion) => {
    const matched = venuesData.find((v) => v.id === promo.venue_id)
    setDetailVenue(matched ?? promoToVenue(promo))
  }
  const openWorkspace = (reservationId: string | null = null) => {
    setWorkspaceReservationId(reservationId)
    setWorkspaceOpen(true)
  }
  const customer = userName && customerId ? { id: customerId, name: userName } : null
  const modalAccount = accountOpen && (
    <Suspense fallback={null}>
      <AccountModal
        user={userName}
        onClose={() => setAccountOpen(false)}
        onLogin={(name, _email, resolvedId) => {
          setUserName(name)
          setCustomerId(resolvedId)
          addNotification('Chào mừng đến DineVina', 'Hồ sơ thực khách đã sẵn sàng để đặt bàn.')
        }}
        onLogout={() => {
          void clearAuthSession()
          setUserName('')
          setCustomerId('')
          setAccountOpen(false)
          setWorkspaceOpen(false)
          setNotificationsOpen(false)
          setEventOpen(false)
          setSelectedVenue(null)
        }}
      />
    </Suspense>
  )
  const panelNotifications = notificationsOpen && userName && (
    <NotificationPanel
      notifications={notifications}
      onClose={() => setNotificationsOpen(false)}
      onReadOne={(id) => setNotifications((items) => items.map((entry) => entry.id === id ? { ...entry, read: true } : entry))}
      onReadAll={() => setNotifications((items) => items.map((item) => ({ ...item, read: true })))}
    />
  )
  const modalWorkspace = workspaceOpen && (
    <Suspense fallback={null}>
      <WorkspaceModal
        customerId={customerId}
        initialReservationId={workspaceReservationId}
        onClose={() => setWorkspaceOpen(false)}
      />
    </Suspense>
  )

  if (restoringSession) return <p role="status">Đang kiểm tra phiên đăng nhập…</p>

  if (isAboutPage) {
    return (
      <div className="app-shell about-page">
        <SiteHeader
          isAbout
          onAccount={() => setAccountOpen(true)}
          onWorkspace={() => requireAccount(() => openWorkspace())}
          onNotifications={() => setNotificationsOpen((value) => !value)}
          userName={userName}
          unreadCount={unreadCount}
        />
        <main><AboutContent /></main>
        <SiteFooter />
        {panelNotifications}
        {modalAccount}
        {modalWorkspace}
      </div>
    )
  }

  return (
    <div id="top" className="app-shell">
      <SiteHeader onAssistant={() => setAssistantOpen(true)} onAccount={() => setAccountOpen(true)} onWorkspace={() => requireAccount(() => openWorkspace())} onNotifications={() => setNotificationsOpen((value) => !value)} userName={userName} unreadCount={unreadCount} />

      <main>
        <HeroSection
          query={query} area={area} heroTime={heroTime} loadingVenues={loadingVenues}
          apiConnected={apiConnected} resultCount={totalVenues}
          onQueryChange={setQuery} onAreaChange={setArea} onHeroTimeChange={setHeroTime} onSubmit={findTable}
        />

        <PromoCardsSection
          onSelectParty={() => { setOffer('Có ưu đãi'); showRestaurants() }}
          onOpenAssistant={() => setAssistantOpen(true)}
        />

        <DiscoveryFilters
          area={area} priceRange={priceRange} category={category} purpose={purpose} offer={offer}
          privateRoom={privateRoom} meal={meal} businessType={businessType} serviceType={serviceType}
          amenity={amenity} sort={sort} advancedFiltersOpen={advancedFiltersOpen} activeFilters={activeFilters}
          onAreaChange={setArea} onPriceRangeChange={setPriceRange} onCategoryChange={setCategory}
          onPurposeChange={setPurpose} onOfferChange={setOffer} onPrivateRoomChange={setPrivateRoom}
          onMealChange={setMeal} onBusinessTypeChange={setBusinessType} onServiceTypeChange={setServiceType}
          onAmenityChange={setAmenity} onSortChange={setSort}
          onToggleAdvanced={() => setAdvancedFiltersOpen((value) => !value)} onClearFilters={clearFilters}
        />

        <LivePromotionsSection onSelectPromotion={openPromoVenue} />

        <section id="restaurants" className="restaurants-section content-width" tabIndex={-1} aria-labelledby="restaurant-results-heading">
          <div className="section-heading" data-reveal><div><p className="eyebrow">Tuyển chọn cho bạn</p><h2 id="restaurant-results-heading">{bookingDiscovery?.excludeVenueId ? 'Tìm quán khác' : 'Nhà hàng nổi bật tại Sài Gòn'}</h2><p>Không gian đẹp, thông tin rõ ràng và khung giờ còn trống theo thời gian thực.</p></div><span className="result-count">{loadingVenues ? 'Đang tải…' : `${totalVenues} kết quả`}</span></div>
          {bookingDiscovery && (
            <div className="booking-discovery-context">
              <p><b>{bookingDateLabel(bookingDiscovery.criteria.date)} · {bookingDiscovery.criteria.partySize} khách{bookingDiscovery.criteria.preferredTime && ' · ' + bookingDiscovery.criteria.preferredTime}</b> <span>Chọn một quán để kiểm tra giờ còn chỗ.</span></p>
              <button type="button" className="outline-button" onClick={() => setBookingDiscovery(null)}>Bỏ tiêu chí đặt bàn</button>
            </div>
          )}
          {loadingVenues ? (
            <div className="empty-state" role="status"><span>◷</span><h3>Đang tải danh sách nhà hàng…</h3><p>Vui lòng chờ trong giây lát.</p></div>
          ) : bookingVenues.length > 0 ? (
            <div className="venue-grid">{bookingVenues.map((venue) => <VenueCard key={venue.id} venue={venue} onBook={openBooking} onDetail={setDetailVenue} />)}</div>
          ) : (
            <div className="empty-state" role={apiConnected ? 'status' : 'alert'}>
              <span>⌕</span>
              <h3>{!apiConnected ? 'Không kết nối được dữ liệu nhà hàng' : 'Chưa tìm thấy lựa chọn phù hợp'}</h3>
              <p>{!apiConnected ? 'Vui lòng kiểm tra kết nối máy chủ rồi thử tải lại.' : 'Thử nới lỏng một vài tiêu chí trong bộ lọc hoặc xóa từ khóa tìm kiếm.'}</p>
              {!apiConnected ? (
                <button type="button" className="outline-button" onClick={() => setVenueReloadTick((v) => v + 1)}>Thử lại</button>
              ) : (
                <button type="button" className="ghost-button" onClick={() => { setQuery(''); clearFilters() }}>Xóa bộ lọc</button>
              )}
            </div>
          )}
          {totalVenues > 20 && <nav aria-label="Phân trang nhà hàng"><button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>Trang trước</button><span> Trang {page} / {Math.ceil(totalVenues / 20)} </span><button type="button" disabled={page * 20 >= totalVenues} onClick={() => setPage(page + 1)}>Trang sau</button></nav>}
        </section>

        <EventCtaSection onRequestEvent={() => requireAccount(() => setEventOpen(true))} />
        <PartnerCtaSection partnerUrl={getPortalUrl('partner')} />
      </main>

      <SiteFooter />
      <button type="button" className="ai-fab" onClick={() => setAssistantOpen((value) => !value)} aria-label="Mở trợ lý AI">✦</button>
      {panelNotifications}
      {assistantOpen && (
        <Suspense fallback={null}>
          <RecommenderModal
            onClose={() => setAssistantOpen(false)}
            onBookItem={bookFromRecommendation}
            onInspectVenue={(venue) => { setAssistantOpen(false); setDetailVenue(venue) }}
            onApplyF3Fallback={applyF3Fallback}
          />
        </Suspense>
      )}
      {bookingVenue && (
        <Suspense fallback={null}>
          <BookingFlow
            key={bookingVenue.id} venue={bookingVenue} demoLocations={activeBranchDemo ? demoLocations : undefined}
            initialCriteria={bookingDiscovery?.criteria} customer={customer} signedIn={Boolean(userName)} visible={!accountOpen}
            onClose={() => { setSelectedVenue(null); setBranchDemoOpen(false) }} onSignIn={() => setAccountOpen(true)}
            onFindOther={findOtherVenue} onTrack={(id) => { setSelectedVenue(null); openWorkspace(id) }}
          />
        </Suspense>
      )}
      {detailVenue && <Suspense fallback={null}><VenueDetailModal venue={detailVenue} onClose={() => setDetailVenue(null)} onBook={openBooking} /></Suspense>}
      {eventOpen && (
        <Suspense fallback={null}>
          <EventBookingModal
            venuesList={venuesData}
            defaultName={userName}
            onClose={() => setEventOpen(false)}
            onCreated={(inquiry) => {
              addNotification('Đã gửi yêu cầu tiệc', `Mã ${inquiry.inquiry_code} tại ${inquiry.venue_name}.`)
            }}
          />
        </Suspense>
      )}
      {modalAccount}
      {modalWorkspace}
    </div>
  )
}

export default App
