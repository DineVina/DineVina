import { useEffect, useState } from 'react'
import ReservationDialog from './ReservationDialog'
import { mapSummaryToVenue } from './venueTypes'
import type { ApiVenueDetail, Venue } from './venueTypes'

export default function VenueDetailModal({
  venue,
  onClose,
  onBook,
}: {
  venue: Venue
  onClose: () => void
  onBook: (venue: Venue) => void
}) {
  const [tab, setTab] = useState<'info' | 'menu' | 'reviews'>('info')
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
    fetch(`/api/venues/${encodeURIComponent(venue.id)}`, { signal: controller.signal })
      .then((res) => (res.ok ? (res.json() as Promise<ApiVenueDetail>) : null))
      .then((data) => {
        if (controller.signal.aborted || !data) return
        setDetail({
          ...mapSummaryToVenue(data),
          address: `${data.address}, ${data.district}, ${data.city}`,
          phone: data.contact_phone || '028 3822 8899',
          cancellationPolicy: data.cancellation_policy,
          dishes: data.dishes,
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

  const fallbackMenu = [
    { name: `Khai vị ${detail.cuisine}`, description: 'Nguyên liệu theo mùa, trình bày tinh tế', price: '95.000đ', available: true },
    { name: 'Món đặc trưng của bếp', description: 'Công thức riêng được yêu thích tại nhà hàng', price: '245.000đ', available: true },
    { name: 'Set chia sẻ DineVina', description: 'Phù hợp nhóm 3–4 khách', price: '699.000đ', available: true },
    { name: 'Món theo mùa', description: 'Nhà hàng đang cập nhật nguyên liệu', price: 'Liên hệ', available: false },
  ]

  const displayedMenu = detail.dishes && detail.dishes.length > 0
    ? detail.dishes.map((d) => ({
        name: d.name,
        description: `${d.category_name} · ${d.description}`,
        price: `${d.price_vnd.toLocaleString('vi-VN')}đ`,
        available: d.is_available,
      }))
    : fallbackMenu

  return (
    <ReservationDialog label={`Chi tiết ${detail.name}`} className="feature-modal venue-detail-modal" onClose={onClose}>
      <div className="detail-cover">
        <img src={detail.image} alt={`Không gian ${detail.name}`} />
        <div>
          <p className="eyebrow">{detail.cuisine} · {detail.area}</p>
          <h2>{detail.name}</h2>
          <p>★ {detail.rating} · {detail.reviews} đánh giá · {detail.price}</p>
        </div>
      </div>
      <div className="modal-tabs" role="tablist" aria-label="Thông tin nhà hàng">
        <button type="button" role="tab" aria-selected={tab === 'info'} className={tab === 'info' ? 'active' : ''} onClick={() => setTab('info')}>
          Tổng quan
        </button>
        <button type="button" role="tab" aria-selected={tab === 'menu'} className={tab === 'menu' ? 'active' : ''} onClick={() => setTab('menu')}>
          Thực đơn ({displayedMenu.length})
        </button>
        <button type="button" role="tab" aria-selected={tab === 'reviews'} className={tab === 'reviews' ? 'active' : ''} onClick={() => setTab('reviews')}>
          Đánh giá
        </button>
      </div>
      <div className="feature-modal-body">
        {tab === 'info' && (
          <div className="detail-info">
            <p>{detail.description}</p>
            <div className="detail-facts">
              <span><b>Địa chỉ</b>{detail.address}</span>
              <span><b>Giờ mở cửa</b>{detail.hours}</span>
              <span><b>Liên hệ</b>{loadingDetail ? 'Đang tải…' : detail.phone}</span>
            </div>
            {detail.maxCapacity && (
              <p className="detail-capacity-note">
                <b>Sức chứa tối đa:</b> {detail.maxCapacity} khách · <b>Chính sách:</b> {detail.cancellationPolicy || 'Hủy miễn phí trước giờ hẹn ít nhất 2 tiếng.'}
              </p>
            )}
            <div>
              <h3>Tiện ích nổi bật</h3>
              <div className="tag-row">{detail.amenities.map((item) => <span key={item}>✓ {item}</span>)}</div>
            </div>
          </div>
        )}
        {tab === 'menu' && (
          <div>
            <div className="detail-section-heading">
              <div>
                <h3>Thực đơn nổi bật</h3>
                <p>{loadingDetail ? 'Đang tải thực đơn chi tiết…' : 'Cập nhật gần nhất hôm nay · Giá niêm yết VNĐ'}</p>
              </div>
            </div>
            <div className="menu-grid">
              {displayedMenu.map((dish) => (
                <article className={!dish.available ? 'unavailable' : ''} key={dish.name}>
                  <div>
                    <h4>{dish.name}</h4>
                    <p>{dish.description}</p>
                  </div>
                  <strong>{dish.price}</strong>
                  {!dish.available && <span>Tạm hết</span>}
                </article>
              ))}
            </div>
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
      <div className="feature-modal-footer">
        <span>{detail.cancellationPolicy || 'Hủy miễn phí trước giờ dùng bữa 2 tiếng'}</span>
        <button type="button" className="primary-button" onClick={() => { onClose(); onBook(detail) }}>
          Kiểm tra chỗ trống
        </button>
      </div>
    </ReservationDialog>
  )
}
