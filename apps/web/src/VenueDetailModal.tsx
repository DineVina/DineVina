import { useEffect, useState } from 'react'
import {
  ReservationDialog,
  apiFetch,
  formatCurrencyVnd,
  groupDishesByCategory,
  localizeAddress,
  localizeAmenity,
  localizeCuisine,
  localizeDistrict,
  localizePriceRange,
  mapSummaryToVenue,
} from '@dinevina/shared'
import type { ApiVenueDetail, DishItem, MenuCategory, Venue } from '@dinevina/shared'
import { useT } from './i18n'

export default function VenueDetailModal({
  venue,
  onClose,
  onBook,
}: {
  venue: Venue
  onClose: () => void
  onBook: (venue: Venue) => void
}) {
  const { locale, t } = useT()
  const [tab, setTab] = useState<'info' | 'menu' | 'offers' | 'reviews'>('info')
  const [detail, setDetail] = useState<Venue>(venue)
  const [loadingDetail, setLoadingDetail] = useState(typeof venue.id === 'string')
  const [loadError, setLoadError] = useState(false)

  useEffect(() => {
    setDetail(venue)
    setLoadError(false)
    if (typeof venue.id !== 'string') {
      setLoadingDetail(false)
      return
    }

    const controller = new AbortController()
    setLoadingDetail(true)
    apiFetch(`/api/venues/${encodeURIComponent(venue.id)}`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json() as Promise<ApiVenueDetail>
      })
      .then((data) => {
        if (controller.signal.aborted) return
        setDetail({
          ...mapSummaryToVenue(data),
          address: `${data.address}, ${data.district}, ${data.city}`,
          phone: data.contact_phone || '028 3822 8899',
          cancellationPolicy: data.cancellation_policy,
          dishes: data.dishes,
          menuCategories: data.menu_categories,
          activePromotions: data.active_promotions ?? [],
        })
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingDetail(false)
      })

    return () => controller.abort()
  }, [venue])

  const dishes: DishItem[] = detail.dishes ?? []
  const categories: MenuCategory[] =
    detail.menuCategories && detail.menuCategories.length > 0
      ? detail.menuCategories
      : groupDishesByCategory(dishes)
  const activePromotions = detail.activePromotions ?? []

  return (
    <ReservationDialog label={t('detail.dialogLabel', { name: detail.name })} className="feature-modal venue-detail-modal" onClose={onClose}>
      <div className="detail-cover">
        <img src={detail.image} alt={t('card.imgAlt', { name: detail.name })} />
        <div>
          <p className="eyebrow">{localizeCuisine(detail.cuisine, locale)} · {localizeDistrict(detail.area, locale)}</p>
          <h2>{detail.name}</h2>
          <p>{t('detail.reviewsMeta', { rating: detail.rating, count: detail.reviews, price: localizePriceRange(detail.price, locale) })}</p>
        </div>
      </div>
      <div className="modal-tabs" role="tablist" aria-label={t('detail.tabsLabel')}>
        <button type="button" role="tab" aria-selected={tab === 'info'} className={tab === 'info' ? 'active' : ''} onClick={() => setTab('info')}>
          {t('detail.tabInfo')}
        </button>
        <button type="button" role="tab" aria-selected={tab === 'offers'} className={tab === 'offers' ? 'active' : ''} onClick={() => setTab('offers')}>
          {t('detail.tabOffers', { count: activePromotions.length })}
        </button>
        <button type="button" role="tab" aria-selected={tab === 'menu'} className={tab === 'menu' ? 'active' : ''} onClick={() => setTab('menu')}>
          {t('detail.tabMenu', { count: dishes.length })}
        </button>
        <button type="button" role="tab" aria-selected={tab === 'reviews'} className={tab === 'reviews' ? 'active' : ''} onClick={() => setTab('reviews')}>
          {t('detail.tabReviews')}
        </button>
      </div>
      <div className="feature-modal-body">
        {loadError && <p className="reservation-error" role="alert">{t('detail.menuLoadError')}</p>}
        {tab === 'info' && (
          <div className="detail-info">
            <p>{detail.description}</p>
            {activePromotions.length > 0 && (
              <div className="promo-live-note">
                <b>{t('detail.activePromoNote', { count: activePromotions.length })}</b> {activePromotions[0].title}{' '}
                <button type="button" className="text-button" onClick={() => setTab('offers')}>
                  {t('detail.viewConditions')}
                </button>
              </div>
            )}
            <div className="detail-facts">
              <span><b>{t('detail.address')}</b>{localizeAddress(detail.address, locale)}</span>
              <span><b>{t('detail.hours')}</b>{detail.hours}</span>
              <span><b>{t('detail.contact')}</b>{loadingDetail ? t('detail.loading') : (detail.phone === 'Xem chi tiết liên hệ' ? t('card.contactDetail') : detail.phone)}</span>
            </div>
            {detail.maxCapacity && (
              <p className="detail-capacity-note">
                <b>{t('detail.maxCapacity')}</b> {t('results.guests', { count: detail.maxCapacity })} · <b>{t('detail.policy')}</b> {detail.cancellationPolicy || t('detail.defaultPolicy')}
              </p>
            )}
            <div>
              <h3>{t('detail.amenitiesHeading')}</h3>
              <div className="tag-row">{detail.amenities.map((item) => <span key={item}>✓ {localizeAmenity(item, locale)}</span>)}</div>
            </div>
          </div>
        )}
        {tab === 'offers' && (
          <div>
            <div className="detail-section-heading">
              <div>
                <h3>{t('detail.offersHeading')}</h3>
                <p>{t('detail.offersSub')}</p>
              </div>
              <span>{t('livePromo.count', { count: activePromotions.length })}</span>
            </div>
            {loadingDetail && activePromotions.length === 0 ? (
              <div className="empty-inline" role="status">{t('detail.offersLoading')}</div>
            ) : activePromotions.length === 0 ? (
              <div className="empty-inline" role="status">{t('detail.offersEmpty')}</div>
            ) : (
              <div className="promo-detail-list">
                {activePromotions.map((promo) => (
                  <article className="promo-detail-card" key={promo.id}>
                    <div className="promo-detail-head">
                      <h4>{promo.title}</h4>
                      {promo.discount_label && <span className="promo-discount-pill">{promo.discount_label}</span>}
                    </div>
                    {promo.description && <p className="live-promo-desc">{promo.description}</p>}
                    {promo.conditions && (
                      <p className="live-promo-conditions"><b>{t('detail.offersConditions')}</b> {promo.conditions}</p>
                    )}
                    <small>{t('detail.offersValid', { start: promo.starts_at_vn, end: promo.ends_at_vn })}</small>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
        {tab === 'menu' && (
          <div>
            <div className="detail-section-heading">
              <div>
                <h3>{t('detail.menuHeading')}</h3>
                <p>{loadingDetail ? t('detail.menuLoadingSub') : t('detail.menuSub')}</p>
              </div>
              <span>{t('detail.menuCategoriesCount', { count: categories.length })}</span>
            </div>
            {loadingDetail && dishes.length === 0 ? (
              <div className="empty-inline" role="status">{t('detail.menuLoading')}</div>
            ) : categories.length === 0 ? (
              <div className="empty-inline" role="status">{t('detail.menuEmpty')}</div>
            ) : (
              <div className="menu-category-list">
                {categories.map((cat) => (
                  <section className="menu-category-group" key={cat.category_name}>
                    <h4 className="menu-category-title">{cat.category_name}</h4>
                    <div className="menu-grid">
                      {cat.dishes.map((dish) => (
                        <article className={!dish.is_available ? 'unavailable' : ''} key={dish.id}>
                          <div>
                            <div className="dish-title-row">
                              <h5>{dish.name}</h5>
                              {dish.is_signature && <span className="dish-badge signature">{t('detail.signature')}</span>}
                            </div>
                            {dish.description && <p>{dish.description}</p>}
                            {dish.dietary_tags && dish.dietary_tags.length > 0 && (
                              <div className="dish-tags">
                                {dish.dietary_tags.map((tag) => <span key={tag}>{tag}</span>)}
                              </div>
                            )}
                          </div>
                          <strong>{formatCurrencyVnd(dish.price_vnd, locale)}</strong>
                          {!dish.is_available && <span className="dish-unavailable-label">{t('detail.unavailable')}</span>}
                        </article>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </div>
        )}
        {tab === 'reviews' && (
          <div>
            <div className="review-summary">
              <strong>{detail.rating}</strong>
              <div>
                <span aria-hidden="true">★★★★★</span>
                <p>{t('detail.reviewsSub', { count: detail.reviews })}</p>
              </div>
            </div>
            <div className="review-list">
              <article>
                <div><b>Minh Anh</b><span aria-hidden="true">★★★★★</span></div>
                <p>{t('detail.review1')}</p>
                <small>{t('detail.review1Meta')}</small>
              </article>
              <article>
                <div><b>Thanh Nam</b><span aria-hidden="true">★★★★★</span></div>
                <p>{t('detail.review2')}</p>
                <small>{t('detail.review2Meta')}</small>
                <blockquote>{t('detail.review2Reply')}</blockquote>
              </article>
            </div>
          </div>
        )}
      </div>
      <div className="feature-modal-footer">
        <span>{detail.cancellationPolicy || t('detail.footerPolicy')}</span>
        <button type="button" className="primary-button" onClick={() => { onClose(); onBook(detail) }}>
          {t('detail.checkAvailability')}
        </button>
      </div>
    </ReservationDialog>
  )
}
