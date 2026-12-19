/// <reference types="vite/client" />

import { FormEvent, Suspense, lazy, useEffect, useMemo, useState } from 'react'
import {
  SiteFooter,
  SiteHeader,
  apiFetch,
  bookingDateLabel,
  clearAuthSession,
  demoCustomerId,
  getPortalUrl,
  mapSummaryToVenue,
  todayInVietnam,
} from '@dinevina/shared'
import type { ApiVenueSummary, EventRequest, NotificationItem, PublicPromotion, Venue } from '@dinevina/shared'
import AboutContent from './AboutContent'
import type { BookingCriteria } from './BookingModal'
import DiscoveryFilters from './DiscoveryFilters'
import HeroSection from './HeroSection'
import { DealsPromoSection, EventCtaSection, PartnerCtaSection } from './PromoAndCtaSections'
import { AssistantPanel, NotificationPanel } from './QuickPanels'
import VenueCard from './VenueCard'
import { demoLocations } from './branchBookingDemo'

const AccountModal = lazy(() => import('./AccountModal'))
const BookingFlow = lazy(() => import('./BookingFlow'))
const EventBookingModal = lazy(() => import('./EventBookingModal'))
const VenueDetailModal = lazy(() => import('./VenueDetailModal'))
const WorkspaceModal = lazy(() => import('./WorkspaceModal'))

function App() {
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [area, setArea] = useState('Tất cả khu vực')
  const [category, setCategory] = useState('Tất cả')
  const [amenity, setAmenity] = useState('Tất cả tiện ích')
  const [sort, setSort] = useState('Phù hợp nhất')
  const [priceRange, setPriceRange] = useState('Giá trung bình')
  const [purpose, setPurpose] = useState('Phù hợp')
  const [offer, setOffer] = useState('Ưu đãi')
  const [privateRoom, setPrivateRoom] = useState('Phòng riêng')
  const [meal, setMeal] = useState('Bữa ăn hàng ngày')
  const [businessType, setBusinessType] = useState('Loại hình kinh doanh')
  const [serviceType, setServiceType] = useState('Kiểu phục vụ')
  const [advancedFiltersOpen, setAdvancedFiltersOpen] = useState(false)

  const [venuesData, setVenuesData] = useState<Venue[]>([])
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
  const [eventRequests, setEventRequests] = useState<EventRequest[]>([
    { id: 1, venueName: 'Hoàng Gia Lẩu & Nướng Than Hoa', occasion: 'Sinh nhật', date: '2026-11-26', guests: '24', budget: '10–20 triệu', needs: 'Phòng VIP & máy chiếu', status: 'Đã gửi đề xuất', messages: ['Bạn: Cần không gian riêng cho 24 khách.', 'Nhà hàng: Đã gửi gói 14,8 triệu gồm menu và phòng VIP.'] },
  ])
  const [notifications, setNotifications] = useState<NotificationItem[]>([
    { id: 1, title: 'Bàn đã được xác nhận', message: 'Sora Sushi Dining xác nhận bàn lúc 19:00 ngày 20/10.', read: false },
    { id: 2, title: 'Đề xuất tiệc mới', message: 'Hoàng Gia Lẩu & Nướng đã gửi gói tiệc cho 24 khách.', read: false },
  ])
  const isAboutPage = window.location.pathname.replace(/\/$/, '') === '/gioi-thieu'

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query), 200)
    return () => window.clearTimeout(timer)
  }, [query])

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

  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams()

    const effectiveQ = debouncedQuery.trim() || (category === 'Đặt tiệc' ? 'tiệc' : category === 'Gia đình' ? 'gia đình' : '')
    if (effectiveQ) params.set('q', effectiveQ)
    if (area !== 'Tất cả khu vực') params.set('district', area)

    const cuisineCategories = ['Món Việt', 'Món Nhật', 'Nướng', 'Lẩu', 'Hải sản', 'Món chay']
    if (cuisineCategories.includes(category)) params.set('cuisine', category)

    if (priceRange === 'Dưới 200K') params.set('max_budget', '200000')
    else if (priceRange === '200K – 400K') {
      params.set('min_budget', '200000')
      params.set('max_budget', '400000')
    } else if (priceRange === 'Trên 400K') params.set('min_budget', '400000')

    if (amenity !== 'Tất cả tiện ích') params.set('amenity', amenity)
    else if (privateRoom === 'Có phòng riêng') params.set('amenity', 'Phòng riêng')

    params.set('sort', sort === 'Giá thấp trước' ? 'price_asc' : 'rating')
    params.set('page_size', '50')

    setLoadingVenues(true)
    apiFetch(`/api/venues?${params.toString()}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return response.json() as Promise<{ total: number; items: ApiVenueSummary[] }>
      })
      .then((data) => {
        if (controller.signal.aborted) return
        setVenuesData(data.items.filter((item) => item.sample_label !== 'F5 branch selection demo').map(mapSummaryToVenue))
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
  }, [amenity, area, category, debouncedQuery, priceRange, privateRoom, sort, venueReloadTick])

  const filteredVenues = useMemo(() => venuesData.filter((venue) => {
    const matchesPurpose = purpose === 'Phù hợp' || `${venue.description} ${venue.reason} ${venue.tags.join(' ')} ${venue.amenities.join(' ')}`.toLowerCase().includes(purpose.toLowerCase())
    const promos = venue.activePromotions ?? []
    const matchesOffer = offer === 'Ưu đãi'
      || (offer === 'Có ưu đãi' && promos.length > 0)
      || (offer === 'Ưu đãi từ 15%' && promos.some((p) => p.discount_type === 'percent' && p.discount_value >= 15))
    const matchesPrivateRoom = privateRoom === 'Phòng riêng' || venue.amenities.some((a) => a.toLowerCase().includes('phòng riêng') || a.toLowerCase().includes('vip'))
    const matchesMeal = meal === 'Bữa ăn hàng ngày' || meal === 'Bữa tối' || (meal === 'Bữa trưa' && !venue.hours.startsWith('17')) || (meal === 'Ăn khuya' && venue.hours.includes('23'))
    const matchesBusinessType = businessType === 'Loại hình kinh doanh' || `${venue.tags.join(' ')} ${venue.amenities.join(' ')} ${venue.cuisine} ${venue.description}`.toLowerCase().includes(businessType.toLowerCase().replace('sân vườn', 'ngoài trời'))
    const matchesService = serviceType === 'Kiểu phục vụ' || `${venue.description} ${venue.reason} ${venue.cuisine}`.toLowerCase().includes(serviceType.toLowerCase()) || serviceType === 'Phục vụ tại bàn'
    return matchesPurpose && matchesOffer && matchesPrivateRoom && matchesMeal && matchesBusinessType && matchesService
  }), [businessType, meal, offer, privateRoom, purpose, serviceType, venuesData])

  useEffect(() => {
    const targets = document.querySelectorAll<HTMLElement>('[data-reveal]')
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (reducedMotion || !('IntersectionObserver' in window)) {
      targets.forEach((target) => target.classList.add('is-visible'))
      return
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible')
          observer.unobserve(entry.target)
        }
      })
    }, { threshold: 0.08, rootMargin: '0px 0px -24px' })

    targets.forEach((target) => observer.observe(target))
    return () => observer.disconnect()
  }, [filteredVenues])

  const activeFilters = [
    area !== 'Tất cả khu vực' ? area : '', category !== 'Tất cả' ? category : '', priceRange !== 'Giá trung bình' ? priceRange : '', purpose !== 'Phù hợp' ? purpose : '', offer !== 'Ưu đãi' ? offer : '', privateRoom !== 'Phòng riêng' ? privateRoom : '', meal !== 'Bữa ăn hàng ngày' ? meal : '', businessType !== 'Loại hình kinh doanh' ? businessType : '', serviceType !== 'Kiểu phục vụ' ? serviceType : '', amenity !== 'Tất cả tiện ích' ? amenity : '',
  ].filter(Boolean)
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
  const openPromoVenue = (promo: PublicPromotion) => {
    const matched = venuesData.find((v) => v.id === promo.venue_id)
    if (matched) { setDetailVenue(matched); return }
    setDetailVenue({
      id: promo.venue_id, slug: promo.venue_slug, name: promo.venue_name, area: promo.venue_district,
      cuisine: promo.venue_cuisine, price: '', rating: 4.8, reviews: 0, deal: promo.discount_label,
      image: promo.venue_cover_image, tags: [], reason: '', address: promo.venue_district, hours: '',
      phone: '', amenities: [], description: promo.description, activePromotions: [promo],
    })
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
        onLogin={(name, email, resolvedId) => {
          setUserName(name)
          setCustomerId(resolvedId || demoCustomerId(email))
          addNotification('Chào mừng đến DineVina', 'Hồ sơ thực khách đã sẵn sàng để đặt bàn.')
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
          query={query} area={area} heroTime={heroTime} loadingVenues={loadingVenues}
          apiConnected={apiConnected} resultCount={filteredVenues.length}
          onQueryChange={setQuery} onAreaChange={setArea} onHeroTimeChange={setHeroTime} onSubmit={findTable}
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

        <DealsPromoSection
          onSelectParty={() => { setOffer('Có ưu đãi'); showRestaurants() }}
          onOpenAssistant={() => setAssistantOpen(true)}
          onSelectPromotion={openPromoVenue}
        />

        <section id="restaurants" className="restaurants-section content-width" tabIndex={-1} aria-labelledby="restaurant-results-heading">
          <div className="section-heading" data-reveal><div><p className="eyebrow">Tuyển chọn cho bạn</p><h2 id="restaurant-results-heading">{bookingDiscovery?.excludeVenueId ? 'Tìm quán khác' : 'Nhà hàng nổi bật tại Sài Gòn'}</h2><p>Không gian đẹp, thông tin rõ ràng và khung giờ còn trống theo thời gian thực.</p></div><span className="result-count">{loadingVenues ? 'Đang tải…' : `${filteredVenues.length} kết quả`}</span></div>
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
        </section>

        <EventCtaSection onRequestEvent={() => requireAccount(() => setEventOpen(true))} />
        <PartnerCtaSection partnerUrl={getPortalUrl('partner')} />
      </main>

      <SiteFooter />
      <button type="button" className="ai-fab" onClick={() => setAssistantOpen((value) => !value)} aria-label="Mở trợ lý AI">✦</button>
      {notificationsOpen && userName && (
        <NotificationPanel
          notifications={notifications}
          onClose={() => setNotificationsOpen(false)}
          onReadOne={(id) => setNotifications((items) => items.map((entry) => entry.id === id ? { ...entry, read: true } : entry))}
          onReadAll={() => setNotifications((items) => items.map((item) => ({ ...item, read: true })))}
        />
      )}
      {assistantOpen && <AssistantPanel onClose={() => setAssistantOpen(false)} onSelectCategory={setCategory} onSelectQuery={setQuery} />}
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
      {eventOpen && <Suspense fallback={null}><EventBookingModal venuesList={venuesData} onClose={() => setEventOpen(false)} onSubmit={(request) => { setEventRequests((items) => [{ ...request, id: Date.now(), status: 'Đã gửi', messages: ['Bạn: Đã gửi yêu cầu sự kiện đến nhà hàng.'] }, ...items]); addNotification('Đã gửi yêu cầu tiệc', `${request.venueName} sẽ phản hồi bằng đề xuất.`) }} /></Suspense>}
      {modalAccount}
      {workspaceOpen && (
        <Suspense fallback={null}>
          <WorkspaceModal
            customerId={customerId}
            initialReservationId={workspaceReservationId}
            events={eventRequests}
            onClose={() => setWorkspaceOpen(false)}
            onEventAccept={(id) => {
              setEventRequests((items) => items.map((item) => item.id === id ? { ...item, status: 'Đã chấp nhận', messages: [...item.messages, 'Bạn: Đã chấp nhận đề xuất.'] } : item))
              addNotification('Đề xuất đã được chấp nhận', 'Điều khoản sự kiện đã được lưu trong lịch sử trao đổi.')
            }}
          />
        </Suspense>
      )}
    </div>
  )
}

export default App
