import { useEffect, useState } from 'react'
import {
  RESERVATION_ARRIVAL_GRACE_MINUTES,
  RESERVATION_CANCELLATION_HOURS,
  RESERVATION_RESPONSE_MINUTES,
  apiFetch,
  groupDishesByCategory,
  mapSummaryToVenue,
} from '@dinevina/shared'
import type { ApiVenueDetail, DishItem, MenuCategory, Venue } from '@dinevina/shared'
import { MenuPanel, OffersPanel, ReviewsPanel } from './VenueDetailPanels'
import type { VenueTab } from './venueRoute'
import badgeIcon from './assets/icons/badge-percent.svg'
import checkIcon from './assets/icons/check.svg'
import clockIcon from './assets/icons/clock.svg'
import mapPinIcon from './assets/icons/map-pin.svg'
import phoneIcon from './assets/icons/phone.svg'
import shieldIcon from './assets/icons/shield-check.svg'
import starIcon from './assets/icons/star.svg'
import usersIcon from './assets/icons/users.svg'

type Tab = 'info' | 'menu' | 'offers' | 'reviews'

const SITE_TITLE = document.title

function mapDetail(data: ApiVenueDetail): Venue {
  return {
    ...mapSummaryToVenue(data),
    address: `${data.address}, ${data.district}, ${data.city}`,
    phone: data.contact_phone || '028 3822 8899',
    cancellationPolicy: data.cancellation_policy,
    dishes: data.dishes,
    menuCategories: data.menu_categories,
    activePromotions: data.active_promotions ?? [],
  }
}

export default function VenueDetailPage({
  venueId,
  venue,
  initialTab,
  onBack,
  onBook,
}: {
  venueId: string
  venue?: Venue
  initialTab: VenueTab
  onBack: () => void
  onBook: (venue: Venue) => void
}) {
  const [tab, setTab] = useState<Tab>(initialTab)
  const [detail, setDetail] = useState<Venue | null>(venue ?? null)
  const [loadingDetail, setLoadingDetail] = useState(true)
  const [notFound, setNotFound] = useState(false)

  useEffect(() => {
    setTab(initialTab)
    setDetail(venue ?? null)
    setNotFound(false)
    setLoadingDetail(true)
    const controller = new AbortController()
    apiFetch(`/api/venues/${encodeURIComponent(venueId)}`, { signal: controller.signal })
      .then((res) => (res.ok ? (res.json() as Promise<ApiVenueDetail>) : null))
      .then((data) => {
        if (controller.signal.aborted) return
        if (data) setDetail(mapDetail(data))
        else if (!venue) setNotFound(true)
      })
      .catch(() => {
        if (!controller.signal.aborted && !venue) setNotFound(true)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingDetail(false)
      })
    return () => controller.abort()
  }, [venueId, venue, initialTab])

  useEffect(() => {
    if (!detail) return
    document.title = `${detail.name} · DineVina`
    return () => { document.title = SITE_TITLE }
  }, [detail])

  if (notFound) {
    return (
      <main className="venue-page venue-not-found content-width" aria-label="Không tìm thấy nhà hàng">
        <p className="venue-not-found-code" aria-hidden="true">404</p>
        <h1>Không tìm thấy nhà hàng này</h1>
        <p>Nhà hàng có thể đã ngừng hoạt động trên DineVina hoặc đường dẫn bị sai. Bạn thử tìm nhà hàng khác nhé.</p>
        <div>
          <a className="outline-button" href="/">Về trang chủ</a>
          <a className="primary-button" href="/#restaurants">Tìm nhà hàng</a>
        </div>
      </main>
    )
  }

  if (!detail) {
    return (
      <main className="venue-page content-width" aria-busy="true">
        <p className="empty-inline" role="status">Đang tải thông tin nhà hàng…</p>
      </main>
    )
  }

  const dishes: DishItem[] = detail.dishes ?? []
  const categories: MenuCategory[] =
    detail.menuCategories && detail.menuCategories.length > 0 ? detail.menuCategories : groupDishesByCategory(dishes)
  const activePromotions = detail.activePromotions ?? []
  const signatureDishes = dishes.filter((dish) => dish.is_signature).slice(0, 3)
  const galleryDishes = dishes.filter((dish) => dish.image_url).slice(0, 4)
  const cancellation = detail.cancellationPolicy || `Hủy miễn phí trước giờ dùng bữa ${RESERVATION_CANCELLATION_HOURS} tiếng`
  const tabs: Array<{ key: Tab; label: string }> = [
    { key: 'info', label: 'Tổng quan' },
    { key: 'offers', label: `Ưu đãi (${activePromotions.length})` },
    { key: 'menu', label: `Thực đơn (${dishes.length})` },
    { key: 'reviews', label: `Đánh giá (${detail.reviews})` },
  ]

  return (
    <main className="venue-page" aria-label={`Chi tiết ${detail.name}`}>
      <header className="content-width venue-page-head">
        <nav className="venue-breadcrumb" aria-label="Đường dẫn">
          <button type="button" onClick={onBack}>Khám phá</button>
          <span aria-hidden="true">/</span>
          <span>{detail.area}</span>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{detail.name}</span>
        </nav>
        <h1>{detail.name}</h1>
        <p className="venue-page-meta">
          <span className="venue-page-rating">
            <img src={starIcon} alt="" width="16" height="16" />
            <b>{detail.rating}</b>
            <button type="button" onClick={() => setTab('reviews')}>{detail.reviews} đánh giá</button>
          </span>
          <span>{detail.cuisine}</span>
          <span>{detail.address || detail.area}</span>
          <span>{detail.price}</span>
        </p>
        <div className="venue-gallery" data-count={galleryDishes.length}>
          {detail.image && (
            <img
              className="venue-gallery-main"
              src={detail.image}
              alt={`Không gian ${detail.name}`}
              onError={(event) => { event.currentTarget.hidden = true }}
            />
          )}
          {galleryDishes.map((dish) => (
            <img key={dish.id} src={dish.image_url} alt={dish.name} loading="lazy" />
          ))}
        </div>
      </header>

      <div className="content-width venue-page-body">
        <div className="venue-page-main">
          <div className="modal-tabs venue-tabs" role="tablist" aria-label="Thông tin nhà hàng">
            {tabs.map((item) => (
              <button type="button" role="tab" key={item.key} aria-selected={tab === item.key}
                className={tab === item.key ? 'active' : ''} onClick={() => setTab(item.key)}>
                {item.label}
              </button>
            ))}
          </div>
          <div className="venue-tab-panel" role="tabpanel">
            {tab === 'info' && (
              <div className="detail-info">
                <p>{detail.description}</p>
                <div className="detail-facts">
                  <span><img src={mapPinIcon} alt="" width="20" height="20" /><b>Địa chỉ</b>{detail.address}</span>
                  <span><img src={clockIcon} alt="" width="20" height="20" /><b>Giờ mở cửa</b>{detail.hours}</span>
                  <span><img src={phoneIcon} alt="" width="20" height="20" /><b>Liên hệ</b>{loadingDetail ? 'Đang tải…' : detail.phone}</span>
                  {detail.maxCapacity && <span><img src={usersIcon} alt="" width="20" height="20" /><b>Sức chứa tối đa</b>{detail.maxCapacity} khách</span>}
                </div>
                <section>
                  <h2>Tiện ích</h2>
                  <ul className="detail-amenities">
                    {detail.amenities.map((item) => <li key={item}><img src={checkIcon} alt="" width="18" height="18" />{item}</li>)}
                  </ul>
                </section>
                {signatureDishes.length > 0 && (
                  <section>
                    <div className="venue-section-title">
                      <h2>Món đặc trưng</h2>
                      <button type="button" className="text-button" onClick={() => setTab('menu')}>Xem thực đơn</button>
                    </div>
                    <div className="venue-signature-grid">
                      {signatureDishes.map((dish) => (
                        <article key={dish.id}>
                          <div className="venue-signature-photo">{dish.image_url && <img src={dish.image_url} alt={dish.name} loading="lazy" />}</div>
                          <h3>{dish.name}</h3>
                          <p>{dish.price_vnd.toLocaleString('vi-VN')}đ</p>
                        </article>
                      ))}
                    </div>
                  </section>
                )}
                <section>
                  <h2>Chính sách đặt bàn</h2>
                  <ul className="venue-policy-list">
                    <li>{cancellation}.</li>
                    <li>Nhà hàng có {RESERVATION_RESPONSE_MINUTES} phút để xác nhận hoặc từ chối yêu cầu đặt bàn.</li>
                    <li>Nhà hàng giữ bàn {RESERVATION_ARRIVAL_GRACE_MINUTES} phút sau giờ hẹn trước khi ghi nhận vắng mặt.</li>
                  </ul>
                </section>
              </div>
            )}
            {tab === 'offers' && <OffersPanel promotions={activePromotions} loading={loadingDetail} />}
            {tab === 'menu' && <MenuPanel categories={categories} dishCount={dishes.length} loading={loadingDetail} />}
            {tab === 'reviews' && <ReviewsPanel venue={detail} />}
          </div>
        </div>

        <aside className="detail-booking-card" aria-label="Đặt bàn">
          <h2>Đặt bàn</h2>
          <p>{detail.price}</p>
          {activePromotions.length > 0 && (
            <button type="button" className="detail-booking-promo" onClick={() => setTab('offers')}>
              <img src={badgeIcon} alt="" width="18" height="18" />
              {activePromotions[0].title}
            </button>
          )}
          <button type="button" className="primary-button full" onClick={() => onBook(detail)}>
            Đặt bàn
          </button>
          <ul>
            <li><img src={shieldIcon} alt="" width="16" height="16" />{cancellation}</li>
            <li><img src={clockIcon} alt="" width="16" height="16" />Nhà hàng xác nhận trong {RESERVATION_RESPONSE_MINUTES} phút</li>
          </ul>
        </aside>
      </div>
    </main>
  )
}
