/// <reference types="vite/client" />

import { FormEvent, Suspense, lazy, useEffect, useMemo, useState } from 'react'
import {
  SiteHeader,
  getPortalUrl,
  mapSummaryToVenue,
  todayInVietnam,
} from '@dinevina/shared'
import type {
  NotificationItem, PublicPromotion,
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
import RestaurantResults from './RestaurantResults'
import type { BookingDiscovery } from './RestaurantResults'
import { useCustomerSession } from './useCustomerSession'
import { useVenueSearch } from './useVenueSearch'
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
  DEFAULT_PRICE_RANGE, DEFAULT_SORT, buildActiveFilterChips,
} from './venueFilters'

const AccountModal = lazy(() => import('./AccountModal'))
const BookingFlow = lazy(() => import('./BookingFlow'))
const EventBookingModal = lazy(() => import('./EventBookingModal'))
const RecommenderModal = lazy(() => import('./RecommenderModal'))
const VenueDetailPage = lazy(() => import('./VenueDetailPage'))
const WorkspaceModal = lazy(() => import('./WorkspaceModal'))

function App() {
  const [query, setQuery] = useState('')
  const [area, setArea] = useState(DEFAULT_AREA)
  const [cuisine, setCuisine] = useState(DEFAULT_CUISINE)
  const [amenity, setAmenity] = useState(DEFAULT_AMENITY)
  const [sort, setSort] = useState(DEFAULT_SORT)
  const [priceRange, setPriceRange] = useState(DEFAULT_PRICE_RANGE)
  const [offer, setOffer] = useState(DEFAULT_OFFER)

  const [selectedVenue, setSelectedVenue] = useState<(Venue & { id: string }) | null>(null)
  const [branchDemoOpen, setBranchDemoOpen] = useState(
    () => import.meta.env.DEV && new URLSearchParams(window.location.search).get('demo') === 'branches',
  )
  const activeBranchDemo = import.meta.env.DEV && branchDemoOpen
  const bookingVenue = activeBranchDemo ? demoLocations[0] : selectedVenue
  const [heroTime, setHeroTime] = useState('')
  const [bookingDiscovery, setBookingDiscovery] = useState<BookingDiscovery | null>(null)
  const { venueRoute, openVenue, leaveVenue } = useVenueRoute()
  const [assistantOpen, setAssistantOpen] = useState(false)
  const [eventOpen, setEventOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const [workspaceOpen, setWorkspaceOpen] = useState(false)
  const [workspaceReservationId, setWorkspaceReservationId] = useState<string | null>(null)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const { userName, customerId, restoring: restoringSession, signIn, signOut } = useCustomerSession()
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null)
  const [notifications, setNotifications] = useState<NotificationItem[]>(initialNotifications)
  const isAboutPage = window.location.pathname.replace(/\/$/, '') === '/gioi-thieu'

  useEffect(() => {
    if (restoringSession || !pendingAction) return
    setPendingAction(null)
    if (userName) pendingAction()
    else setAccountOpen(true)
  }, [pendingAction, restoringSession, userName])

  useEffect(() => {
    if (!notificationsOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setNotificationsOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [notificationsOpen])

  const {
    venues: venuesData, total: totalVenues, page, setPage, availableFilters,
    connected: apiConnected, loading: loadingVenues, reload: reloadVenues,
  } = useVenueSearch({
    query, area, cuisine, priceRange, offer, amenity, sort, enabled: !isAboutPage,
    partySize: bookingDiscovery?.criteria.partySize, excludeVenueId: bookingDiscovery?.excludeVenueId,
  })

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
          signIn(name, resolvedId)
          addNotification('Chào mừng đến DineVina', 'Hồ sơ thực khách đã sẵn sàng để đặt bàn.')
        }}
        onLogout={() => {
          signOut()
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
        <Suspense fallback={<main className="venue-page"><p className="staff-empty" role="status">Đang tải thông tin nhà hàng…</p></main>}>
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

        <RestaurantResults
          discovery={bookingDiscovery} venues={bookingVenues} total={totalVenues} page={page}
          loading={loadingVenues} connected={apiConnected}
          onClearDiscovery={() => setBookingDiscovery(null)} onPageChange={setPage}
          onRetry={reloadVenues} onClearSearch={() => { setQuery(''); clearFilters() }}
          onBook={openBooking} onDetail={(venue) => openVenue(venue)}
        />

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
