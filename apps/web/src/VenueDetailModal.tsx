import { useEffect, useState } from 'react'
import { RESERVATION_CANCELLATION_HOURS, ReservationDialog, apiFetch, groupDishesByCategory, mapSummaryToVenue } from '@dinevina/shared'
import type { ApiVenueDetail, DishItem, MenuCategory, Venue } from '@dinevina/shared'

export default function VenueDetailModal({
  venue,
  onClose,
  onBook,
  initialTab = 'info',
}: {
  venue: Venue
  onClose: () => void
  onBook: (venue: Venue) => void
  initialTab?: 'info' | 'offers'
}) {
  const [tab, setTab] = useState<'info' | 'menu' | 'offers' | 'reviews'>(initialTab)
  const [detail, setDetail] = useState<Venue>(venue)
  const [loadingDetail, setLoadingDetail] = useState(typeof venue.id === 'string')

  useEffect(() => {
    setDetail(venue)
    if (typeof venue.id !== 'string') {
      setLoadingDetail(false)
      return
    }

    const controller = new AbortController()
    setLoadingDetail(true)
    apiFetch(`/api/venues/${encodeURIComponent(venue.id)}`, { signal: controller.signal })
      .then((res) => (res.ok ? (res.json() as Promise<ApiVenueDetail>) : null))
      .then((data) => {
        if (controller.signal.aborted || !data) return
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
        // Keep summary fields if detail lookup fails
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
    <ReservationDialog label={`Chi tiết ${detail.name}`} className="feature-modal venue-detail-modal" onClose={onClose}>
      <header className="detail-header">
        <p className="detail-crumbs">{detail.cuisine} · {detail.area}</p>
        <h2>{detail.name}</h2>
        <p className="detail-meta">
          <span className="detail-rating">★ {detail.rating}</span>
          <span className="detail-reviews">{detail.reviews} đánh giá</span>
          <span>{detail.price}</span>
        </p>
      </header>
      {detail.image && (
        <div className="detail-cover">
          <img
            src={detail.image}
            alt={`Không gian ${detail.name}`}
            onError={(event) => { event.currentTarget.hidden = true }}
          />
        </div>
      )}
      <div className="detail-layout">
        <div className="detail-main">
          <div className="modal-tabs" role="tablist" aria-label="Thông tin nhà hàng">
            <button type="button" role="tab" aria-selected={tab === 'info'} className={tab === 'info' ? 'active' : ''} onClick={() => setTab('info')}>
              Tổng quan
            </button>
            <button type="button" role="tab" aria-selected={tab === 'offers'} className={tab === 'offers' ? 'active' : ''} onClick={() => setTab('offers')}>
              Ưu đãi ({activePromotions.length})
            </button>
            <button type="button" role="tab" aria-selected={tab === 'menu'} className={tab === 'menu' ? 'active' : ''} onClick={() => setTab('menu')}>
              Thực đơn ({dishes.length})
            </button>
            <button type="button" role="tab" aria-selected={tab === 'reviews'} className={tab === 'reviews' ? 'active' : ''} onClick={() => setTab('reviews')}>
              Đánh giá
            </button>
          </div>
          <div className="feature-modal-body">
            {tab === 'info' && (
              <div className="detail-info">
                <p>{detail.description}</p>
                {activePromotions.length > 0 && (
                  <div className="promo-live-note">
                    <b>Đang có {activePromotions.length} ưu đãi hợp lệ:</b> {activePromotions[0].title}{' '}
                    <button type="button" className="text-button" onClick={() => setTab('offers')}>
                      Xem điều kiện →
                    </button>
                  </div>
                )}
                <div className="detail-facts">
                  <span><b>Địa chỉ</b>{detail.address}</span>
                  <span><b>Giờ mở cửa</b>{detail.hours}</span>
                  <span><b>Liên hệ</b>{loadingDetail ? 'Đang tải…' : detail.phone}</span>
                  {detail.maxCapacity && <span><b>Sức chứa tối đa</b>{detail.maxCapacity} khách</span>}
                </div>
                <div>
                  <h3>Tiện ích nổi bật</h3>
                  <ul className="detail-amenities">{detail.amenities.map((item) => <li key={item}>{item}</li>)}</ul>
                </div>
              </div>
            )}
            {tab === 'offers' && (
              <div>
                <div className="detail-section-heading">
                  <div>
                    <h3>Ưu đãi đang có hiệu lực</h3>
                    <p>Đã kiểm duyệt và còn trong thời gian áp dụng (giờ Việt Nam)</p>
                  </div>
                  <span>{activePromotions.length} ưu đãi</span>
                </div>
                {loadingDetail && activePromotions.length === 0 ? (
                  <div className="empty-inline" role="status">Đang tải ưu đãi…</div>
                ) : activePromotions.length === 0 ? (
                  <div className="empty-inline" role="status">Nhà hàng hiện chưa có chương trình ưu đãi nào đang áp dụng.</div>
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
                          <p className="live-promo-conditions"><b>Điều kiện áp dụng:</b> {promo.conditions}</p>
                        )}
                        <small>Hiệu lực: {promo.starts_at_vn} → {promo.ends_at_vn} (Asia/Ho_Chi_Minh)</small>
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
                    <h3>Thực đơn nhà hàng</h3>
                    <p>{loadingDetail ? 'Đang tải thực đơn chi tiết…' : 'Cập nhật trực tiếp từ nhà hàng · Giá niêm yết VNĐ'}</p>
                  </div>
                  <span>{categories.length} danh mục</span>
                </div>
                {loadingDetail && dishes.length === 0 ? (
                  <div className="empty-inline" role="status">Đang tải thực đơn…</div>
                ) : categories.length === 0 ? (
                  <div className="empty-inline" role="status">Nhà hàng chưa cập nhật thực đơn.</div>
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
                                  {dish.is_signature && <span className="dish-badge signature">Món đặc trưng</span>}
                                </div>
                                {dish.description && <p>{dish.description}</p>}
                                {dish.dietary_tags && dish.dietary_tags.length > 0 && (
                                  <div className="dish-tags">
                                    {dish.dietary_tags.map((tag) => <span key={tag}>{tag}</span>)}
                                  </div>
                                )}
                              </div>
                              <strong>{dish.price_vnd.toLocaleString('vi-VN')}đ</strong>
                              {!dish.is_available && <span className="dish-unavailable-label">Hết món</span>}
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
                    <p>Từ {detail.reviews} lượt đánh giá đã xác minh</p>
                  </div>
                </div>
                <div className="review-list">
                  <article>
                    <div><b>Minh Anh</b><span aria-hidden="true">★★★★★</span></div>
                    <p>Không gian đúng mô tả, nhân viên xác nhận bàn nhanh và món ăn vừa vị.</p>
                    <small>Đã dùng bữa · 12/10/2026</small>
                  </article>
                  <article>
                    <div><b>Thanh Nam</b><span aria-hidden="true">★★★★★</span></div>
                    <p>Đặt bàn thuận tiện, ưu đãi được giải thích rõ ràng.</p>
                    <small>Đã dùng bữa · 08/10/2026</small>
                    <blockquote>Nhà hàng: Cảm ơn bạn đã lựa chọn chúng tôi!</blockquote>
                  </article>
                </div>
              </div>
            )}
          </div>
        </div>
        <aside className="detail-booking-card" aria-label="Đặt bàn">
          <h3>Đặt bàn</h3>
          <p>{detail.price}</p>
          {activePromotions.length > 0 && (
            <p className="detail-booking-promo">{activePromotions[0].title}</p>
          )}
          <button type="button" className="primary-button full" onClick={() => { onClose(); onBook(detail) }}>
            Kiểm tra chỗ trống
          </button>
          <ul>
            <li>{detail.cancellationPolicy || `Hủy miễn phí trước giờ dùng bữa ${RESERVATION_CANCELLATION_HOURS} tiếng`}</li>
          </ul>
        </aside>
      </div>
    </ReservationDialog>
  )
}
