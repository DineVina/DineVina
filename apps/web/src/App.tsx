/// <reference types="vite/client" />

import { FormEvent, Suspense, lazy, useEffect, useMemo, useState } from 'react'
import {
  DEFAULT_PAGE_SIZE,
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
  ApiVenueListResponse, AvailableFilters, NotificationItem, PublicPromotion,
  RecommendationF3Fallback, RecommendationItem, Venue,
} from '@dinevina/shared'
import AboutContent from './AboutContent'
import type { BookingCriteria } from './BookingModal'
import DiscoveryFilters from './DiscoveryFilters'
import HeroSection from './HeroSection'
import LivePromotionsSection from './LivePromotionsSection'
import { CustomerFooter } from './CustomerFooter'
import { EventCtaSection, PartnerCtaSection, PromoCardsSection } from './PromoAndCtaSections'
import { NotificationPanel } from './QuickPanels'
import VenueCard from './VenueCard'
import { useVenueRoute } from './venueRoute'
import { demoLocations } from './branchBookingDemo'
import {
  initialNotifications, promoToVenue, useRevealOnScroll,
} from './demoInitialData'
import {
  DEFAULT_AMENITIES, DEFAULT_CUISINES, DEFAULT_DISTRICTS, buildF3FallbackState,
} from './recommenderFallback'
import {
  DEFAULT_AMENITY, DEFAULT_AREA, DEFAULT_CUISINE, DEFAULT_OFFER,
  DEFAULT_PRICE_RANGE, DEFAULT_SORT, buildActiveFilterChips, buildVenueSearchParams,
} from './venueFilters'

const AccountModal = lazy(() => import('./AccountModal'))
const BookingFlow = lazy(() => import('./BookingFlow'))
const EventBookingModal = lazy(() => import('./EventBookingModal'))
const RecommenderModal = lazy(() => import('./RecommenderModal'))
const VenueDetailPage = lazy(() => import('./VenueDetailPage'))
const WorkspaceModal = lazy(() => import('./WorkspaceModal'))

function App() {
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [area, setArea] = useState(DEFAULT_AREA)
  const [cuisine, setCuisine] = useState(DEFAULT_CUISINE)
  const [amenity, setAmenity] = useState(DEFAULT_AMENITY)
  const [sort, setSort] = useState(DEFAULT_SORT)
  const [priceRange, setPriceRange] = useState(DEFAULT_PRICE_RANGE)
  const [offer, setOffer] = useState(DEFAULT_OFFER)
  const [availableFilters, setAvailableFilters] = useState<AvailableFilters | null>(null)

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
  const { venueRoute, openVenue, leaveVenue } = useVenueRoute()
  const [assistantOpen, setAssistantOpen] = useState(false)
  const [eventOpen, setEventOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const [workspaceOpen, setWorkspaceOpen] = useState(false)
  const [workspaceReservationId, setWorkspaceReservationId] = useState<string | null>(null)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [userName, setUserName] = useState('')
  const [customerId, setCustomerId] = useState('')
  const [restoringSession, setRestoringSession] = useState(true)
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null)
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
    if (restoringSession || !pendingAction) return
    setPendingAction(null)
    if (userName) pendingAction()
    else setAccountOpen(true)
  }, [pendingAction, restoringSession, userName])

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
    const params = buildVenueSearchParams({
      q: debouncedQuery,
      area,
      cuisine,
      priceRange,
      offer,
      amenity,
      sort,
      partySize: bookingDiscovery?.criteria.partySize,
      excludeVenueId: bookingDiscovery?.excludeVenueId,
      page,
      pageSize: DEFAULT_PAGE_SIZE,
    })

    setLoadingVenues(true)
    apiFetch(`/api/venues?${params.toString()}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return response.json() as Promise<ApiVenueListResponse>
      })
      .then((data) => {
        if (controller.signal.aborted) return
        setVenuesData(data.items.map(mapSummaryToVenue))
        setTotalVenues(data.total)
        if (data.available_filters) setAvailableFilters(data.available_filters)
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
  }, [amenity, area, bookingDiscovery?.criteria.partySize, bookingDiscovery?.excludeVenueId, cuisine, debouncedQuery, isAboutPage, offer, page, priceRange, sort, venueReloadTick])

  useEffect(() => { setPage(1) }, [amenity, area, bookingDiscovery?.criteria.partySize, bookingDiscovery?.excludeVenueId, cuisine, debouncedQuery, offer, priceRange, sort])

  const filterState = useMemo(
    () => ({ area, cuisine, priceRange, offer, amenity }),
    [amenity, area, cuisine, offer, priceRange],
  )
  const filteredVenues = venuesData

  // Chạy lại khi quay về từ trang /nha-hang/:id để các phần tử trang chủ vừa dựng lại được hiện ra.
  useRevealOnScroll(venueRoute ? null : filteredVenues)

  const activeFilters = useMemo(() => buildActiveFilterChips(filterState), [filterState])
  const clearFilters = () => {
    setArea(DEFAULT_AREA)
    setCuisine(DEFAULT_CUISINE)
    setAmenity(DEFAULT_AMENITY)
    setPriceRange(DEFAULT_PRICE_RANGE)
    setOffer(DEFAULT_OFFER)
    setSort(DEFAULT_SORT)
  }

  const unreadCount = notifications.filter((item) => !item.read).length
  // Trang hiện ngay khi còn đang kiểm tra phiên; thao tác cần đăng nhập được giữ lại đến khi biết kết quả.
  const requireAccount = (action: () => void) => {
    if (restoringSession) setPendingAction(() => action)
    else if (userName) action()
    else setAccountOpen(true)
  }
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
    const next = buildF3FallbackState(filters, availableFilters)
    setAssistantOpen(false)
    clearFilters()
    setQuery(next.q)
    setArea(next.area)
    setCuisine(next.cuisine)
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
    openVenue(matched ?? promoToVenue(promo), 'offers')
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
          restoring={restoringSession}
        />
        <main><AboutContent /></main>
        <CustomerFooter onWorkspace={() => requireAccount(() => openWorkspace())} />
        {panelNotifications}
        {modalAccount}
        {modalWorkspace}
      </div>
    )
  }

  return (
    <div id="top" className="app-shell">
      <SiteHeader onAssistant={() => setAssistantOpen(true)} onAccount={() => setAccountOpen(true)} onWorkspace={() => requireAccount(() => openWorkspace())} onNotifications={() => setNotificationsOpen((value) => !value)} userName={userName} unreadCount={unreadCount} restoring={restoringSession} />

      {venueRoute ? (
        <Suspense fallback={<main className="venue-page" />}>
          <VenueDetailPage venueId={venueRoute.id} venue={venueRoute.venue} initialTab={venueRoute.tab} onBack={leaveVenue} onBook={openBooking} />
        </Suspense>
      ) : (
      <main>
        <HeroSection
          query={query} area={area} districtOptions={availableFilters?.districts ?? DEFAULT_DISTRICTS}
          heroTime={heroTime} loadingVenues={loadingVenues}
          apiConnected={apiConnected} resultCount={totalVenues}
          onQueryChange={setQuery} onAreaChange={setArea} onHeroTimeChange={setHeroTime} onSubmit={findTable}
        >
          <DiscoveryFilters
            priceRange={priceRange} cuisine={cuisine}
            cuisineOptions={availableFilters?.cuisines ?? DEFAULT_CUISINES}
            offer={offer} amenity={amenity}
            amenityOptions={availableFilters?.amenities ?? DEFAULT_AMENITIES}
            sort={sort} activeFilters={activeFilters}
            onPriceRangeChange={setPriceRange} onCuisineChange={setCuisine}
            onOfferChange={setOffer} onAmenityChange={setAmenity}
            onSortChange={setSort} onClearFilters={clearFilters}
          />
        </HeroSection>

        <PromoCardsSection
          onSelectParty={() => { setOffer('Có ưu đãi'); showRestaurants() }}
          onOpenAssistant={() => setAssistantOpen(true)}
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
            <div className="venue-grid">{bookingVenues.map((venue) => <VenueCard key={venue.id} venue={venue} onBook={openBooking} onDetail={(venue) => openVenue(venue)} />)}</div>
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
          {totalVenues > DEFAULT_PAGE_SIZE && <nav className="venue-pagination" aria-label="Phân trang nhà hàng"><button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>Trang trước</button><span>Trang <b>{page}</b> / {Math.ceil(totalVenues / DEFAULT_PAGE_SIZE)}</span><button type="button" disabled={page * DEFAULT_PAGE_SIZE >= totalVenues} onClick={() => setPage(page + 1)}>Trang sau</button></nav>}
        </section>

        <EventCtaSection onRequestEvent={() => requireAccount(() => setEventOpen(true))} />
        <PartnerCtaSection partnerUrl={getPortalUrl('partner')} />
      </main>
      )}

      <CustomerFooter onAssistant={() => setAssistantOpen(true)} onWorkspace={() => requireAccount(() => openWorkspace())} />
      <button type="button" className="ai-fab" onClick={() => setAssistantOpen((value) => !value)} aria-label="Mở trợ lý AI">✦</button>
      {panelNotifications}
      {assistantOpen && (
        <Suspense fallback={null}>
          <RecommenderModal
            onClose={() => setAssistantOpen(false)}
            onBookItem={bookFromRecommendation}
            onInspectVenue={(venue) => { setAssistantOpen(false); openVenue(venue) }}
            onApplyF3Fallback={applyF3Fallback}
          />
        </Suspense>
      )}
      {bookingVenue && (
        <Suspense fallback={null}>
          <BookingFlow
            key={bookingVenue.id} venue={bookingVenue} demoLocations={activeBranchDemo ? demoLocations : undefined}
            initialCriteria={bookingDiscovery?.criteria} customer={customer} signedIn={Boolean(userName)} visible={!accountOpen}
            onClose={() => { setSelectedVenue(null); setBranchDemoOpen(false) }} onSignIn={() => (restoringSession ? requireAccount(() => {}) : setAccountOpen(true))}
            onFindOther={findOtherVenue} onTrack={(id) => { setSelectedVenue(null); openWorkspace(id) }}
          />
        </Suspense>
      )}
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
