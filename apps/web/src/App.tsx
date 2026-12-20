/// <reference types="vite/client" />

import { FormEvent, Suspense, lazy, useEffect, useState } from 'react'
import {
  SiteFooter,
  SiteHeader,
  bookingDateLabel,
  clearAuthSession,
  getPortalUrl,
  mapSummaryToVenue,
  todayInVietnam,
} from '@dinevina/shared'
import type {
  EventRequest, NotificationItem, PublicPromotion,
  RecommendationF3Fallback, RecommendationItem, Venue,
} from '@dinevina/shared'
import AboutContent from './AboutContent'
import type { BookingCriteria } from './BookingModal'
import DiscoveryFilters from './DiscoveryFilters'
import HeroSection from './HeroSection'
import { DealsPromoSection, EventCtaSection, PartnerCtaSection } from './PromoAndCtaSections'
import { NotificationPanel } from './QuickPanels'
import VenueCard from './VenueCard'
import { demoLocations } from './branchBookingDemo'
import {
  initialEventRequests, initialNotifications, promoToVenue, useRevealOnScroll,
} from './demoInitialData'
import { useT } from './i18n'
import { buildF3FallbackState } from './recommenderFallback'
import { useDiscoveryState } from './useDiscoveryState'

const AccountModal = lazy(() => import('./AccountModal'))
const BookingFlow = lazy(() => import('./BookingFlow'))
const EventBookingModal = lazy(() => import('./EventBookingModal'))
const RecommenderModal = lazy(() => import('./RecommenderModal'))
const VenueDetailModal = lazy(() => import('./VenueDetailModal'))
const WorkspaceModal = lazy(() => import('./WorkspaceModal'))

function App() {
  const { locale, t } = useT()
  const isAboutPage = window.location.pathname.replace(/\/$/, '') === '/gioi-thieu'
  const discovery = useDiscoveryState()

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
  const [eventRequests, setEventRequests] = useState<EventRequest[]>(initialEventRequests)
  const [notifications, setNotifications] = useState<NotificationItem[]>(initialNotifications)

  useEffect(() => {
    document.title = t(isAboutPage ? 'app.aboutTitle' : 'app.title')
  }, [isAboutPage, locale, t])

  useEffect(() => {
    if (!notificationsOpen && !assistantOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setNotificationsOpen(false)
        setAssistantOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [notificationsOpen, assistantOpen])

  useRevealOnScroll(discovery.filteredVenues)

  const unreadCount = notifications.filter((item) => !item.read).length
  const requireAccount = (action: () => void) => (userName ? action() : setAccountOpen(true))
  const addNotification = (title: string, message: string) =>
    setNotifications((items) => [{ id: Date.now(), title, message, read: false }, ...items])

  const bookingVenues = bookingDiscovery?.excludeVenueId
    ? discovery.filteredVenues.filter((venue) => venue.id !== bookingDiscovery.excludeVenueId
      && (venue.maxCapacity === undefined || venue.maxCapacity >= bookingDiscovery.criteria.partySize))
    : discovery.filteredVenues

  function showRestaurants() {
    window.requestAnimationFrame(() => {
      const section = document.getElementById('restaurants')
      section?.focus({ preventScroll: true })
      section?.scrollIntoView()
    })
  }

  function findOtherVenue(criteria: BookingCriteria, venueId: string) {
    setSelectedVenue(null)
    discovery.setQuery('')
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
  const applyF3Fallback = (filters: RecommendationF3Fallback) => {
    const next = buildF3FallbackState(filters, discovery.facets)
    setAssistantOpen(false)
    discovery.clearFilters()
    discovery.setQuery(next.q)
    discovery.setArea(next.area)
    discovery.setCuisine(next.cuisine)
    discovery.setPriceRange(next.priceRange)
    discovery.setAmenity(next.amenity)
    setBookingDiscovery({ criteria: { date: todayInVietnam(), partySize: next.partySize, preferredTime: '' } })
    showRestaurants()
  }
  const openPromoVenue = (promo: PublicPromotion) => {
    const matched = discovery.venuesData.find((v) => v.id === promo.venue_id)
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
          addNotification(t('notif.welcomeTitle'), t('notif.welcomeBody'))
        }}
        onLogout={() => {
          void clearAuthSession()
          setUserName('')
          setCustomerId('')
          setAccountOpen(false)
          setWorkspaceOpen(false)
          setSelectedVenue(null)
        }}
      />
    </Suspense>
  )

  if (isAboutPage) {
    return (
      <div className="app-shell about-page">
        <SiteHeader isAbout onAccount={() => setAccountOpen(true)} userName={userName} unreadCount={unreadCount} />
        <main><AboutContent /></main>
        <SiteFooter />
        {modalAccount}
      </div>
    )
  }

  return (
    <div id="top" className="app-shell">
      <SiteHeader onAssistant={() => setAssistantOpen(true)} onAccount={() => setAccountOpen(true)} onWorkspace={() => requireAccount(() => openWorkspace())} onNotifications={() => setNotificationsOpen((value) => !value)} userName={userName} unreadCount={unreadCount} />

      <main>
        <HeroSection
          query={discovery.query} area={discovery.area} districtOptions={discovery.districtOptions}
          heroTime={heroTime} loadingVenues={discovery.loadingVenues} apiConnected={discovery.apiConnected}
          resultCount={discovery.filteredVenues.length} onQueryChange={discovery.setQuery}
          onAreaChange={discovery.setArea} onHeroTimeChange={setHeroTime} onSubmit={findTable}
        />

        <DiscoveryFilters
          area={discovery.area} priceRange={discovery.priceRange} cuisine={discovery.cuisine}
          categoryChip={discovery.categoryChip} purpose={discovery.purpose} offer={discovery.offer}
          privateRoom={discovery.privateRoom} meal={discovery.meal} businessType={discovery.businessType}
          amenity={discovery.amenity} sort={discovery.sort}
          districtOptions={discovery.districtOptions} cuisineOptions={discovery.cuisineOptions}
          amenityOptions={discovery.amenityOptions} filterLoadError={discovery.filterLoadError}
          advancedFiltersOpen={discovery.advancedFiltersOpen} activeFilters={discovery.activeFilters}
          onAreaChange={discovery.setArea} onPriceRangeChange={discovery.setPriceRange}
          onCuisineChange={discovery.setCuisine} onCategoryChipChange={discovery.selectCategoryChip}
          onPurposeChange={discovery.setPurpose} onOfferChange={discovery.setOffer}
          onPrivateRoomChange={discovery.setPrivateRoom} onMealChange={discovery.setMeal}
          onBusinessTypeChange={discovery.setBusinessType} onAmenityChange={discovery.setAmenity}
          onSortChange={discovery.setSort} onToggleAdvanced={discovery.toggleAdvanced}
          onClearFilters={discovery.clearFilters}
        />

        <DealsPromoSection
          onSelectParty={() => { discovery.setOffer('has_deal'); showRestaurants() }}
          onOpenAssistant={() => setAssistantOpen(true)}
          onSelectPromotion={openPromoVenue}
        />

        <section id="restaurants" className="restaurants-section content-width" tabIndex={-1} aria-labelledby="restaurant-results-heading">
          <div className="section-heading" data-reveal>
            <div>
              <p className="eyebrow">{t('results.eyebrow')}</p>
              <h2 id="restaurant-results-heading">{bookingDiscovery?.excludeVenueId ? t('results.titleOther') : t('results.title')}</h2>
              <p>{t('results.subtitle')}</p>
            </div>
            <span className="result-count">{discovery.loadingVenues ? t('results.loadingCount') : t('results.count', { count: discovery.filteredVenues.length })}</span>
          </div>
          {bookingDiscovery && (
            <div className="booking-discovery-context">
              <p><b>{bookingDateLabel(bookingDiscovery.criteria.date)} · {t('results.guests', { count: bookingDiscovery.criteria.partySize })}{bookingDiscovery.criteria.preferredTime && ` · ${bookingDiscovery.criteria.preferredTime}`}</b> <span>{t('results.contextHint')}</span></p>
              <button type="button" className="outline-button" onClick={() => setBookingDiscovery(null)}>{t('results.clearContext')}</button>
            </div>
          )}
          {discovery.loadingVenues ? (
            <div className="empty-state" role="status"><span aria-hidden="true">◷</span><h3>{t('results.loadingTitle')}</h3><p>{t('results.loadingBody')}</p></div>
          ) : bookingVenues.length > 0 ? (
            <div className="venue-grid">{bookingVenues.map((venue) => <VenueCard key={venue.id} venue={venue} onBook={openBooking} onDetail={setDetailVenue} />)}</div>
          ) : (
            <div className="empty-state" role={discovery.apiConnected ? 'status' : 'alert'}>
              <span aria-hidden="true">⌕</span>
              <h3>{!discovery.apiConnected ? t('results.errorTitle') : t('results.emptyTitle')}</h3>
              <p>{!discovery.apiConnected ? t('results.errorBody') : t('results.emptyBody')}</p>
              {!discovery.apiConnected ? (
                <button type="button" className="outline-button" onClick={discovery.retryLoad}>{t('results.retry')}</button>
              ) : (
                <button type="button" className="ghost-button" onClick={() => { discovery.setQuery(''); discovery.clearFilters() }}>{t('results.clearFilters')}</button>
              )}
            </div>
          )}
        </section>

        <EventCtaSection onRequestEvent={() => requireAccount(() => setEventOpen(true))} />
        <PartnerCtaSection partnerUrl={getPortalUrl('partner')} />
      </main>

      <SiteFooter />
      <button type="button" className="ai-fab" onClick={() => setAssistantOpen((value) => !value)} aria-label={t('app.aiFab')}>✦</button>
      {notificationsOpen && userName && (
        <NotificationPanel
          notifications={notifications}
          onClose={() => setNotificationsOpen(false)}
          onReadOne={(id) => setNotifications((items) => items.map((entry) => entry.id === id ? { ...entry, read: true } : entry))}
          onReadAll={() => setNotifications((items) => items.map((item) => ({ ...item, read: true })))}
        />
      )}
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
      {eventOpen && <Suspense fallback={null}><EventBookingModal venuesList={discovery.venuesData} onClose={() => setEventOpen(false)} onSubmit={(request) => { setEventRequests((items) => [{ ...request, id: Date.now(), status: 'Đã gửi', messages: [`${locale === 'en' ? 'You' : 'Bạn'}: ${request.needs || request.occasion}`] }, ...items]); addNotification(t('notif.eventTitle'), t('notif.eventBody', { venue: request.venueName })) }} /></Suspense>}
      {modalAccount}
      {workspaceOpen && (
        <Suspense fallback={null}>
          <WorkspaceModal
            customerId={customerId} initialReservationId={workspaceReservationId} events={eventRequests}
            onClose={() => setWorkspaceOpen(false)}
            onEventAccept={(id) => {
              setEventRequests((items) => items.map((item) => item.id === id ? { ...item, status: 'Đã chấp nhận', messages: [...item.messages, locale === 'en' ? 'You: Accepted the proposal.' : 'Bạn: Đã chấp nhận đề xuất.'] } : item))
              addNotification(t('notif.eventAcceptTitle'), t('notif.eventAcceptBody'))
            }}
          />
        </Suspense>
      )}
    </div>
  )
}

export default App
