import { useState } from 'react'
import type { Venue } from '@dinevina/shared'

export default function VenueCard({
  venue,
  onBook,
  onDetail,
}: {
  venue: Venue
  onBook: (venue: Venue) => void
  onDetail: (venue: Venue) => void
}) {
  const [saved, setSaved] = useState(false)

  return (
    <article className="venue-card" data-reveal>
      <div className="venue-image-wrap">
        <img
          className="venue-image"
          src={venue.image}
          alt={`Không gian ${venue.name}`}
          loading="lazy"
        />
        {venue.deal && <span className="deal-badge">{venue.deal}</span>}
        <button
          type="button"
          className={`save-button ${saved ? 'saved' : ''}`}
          onClick={() => setSaved((value) => !value)}
          aria-pressed={saved}
          aria-label={saved ? `Bỏ yêu thích ${venue.name}` : `Thêm ${venue.name} vào yêu thích`}
        >
          {saved ? '♥' : '♡'}
        </button>
      </div>
      <div className="venue-content">
        <div className="venue-heading">
          <div>
            <p className="venue-type">{venue.cuisine}</p>
            <h3>{venue.name}</h3>
          </div>
          <span className="rating">★ {venue.rating}</span>
        </div>
        <p className="venue-address">⌖ {venue.area}, TP. Hồ Chí Minh</p>
        <div className="tag-row">
          {venue.tags.map((tag) => <span key={tag}>{tag}</span>)}
        </div>
        <div className="ai-reason">
          <b>✦ Phù hợp trải nghiệm</b>
          <span>{venue.reason}</span>
        </div>
        <button type="button" className="detail-link" onClick={() => onDetail(venue)}>
          Xem chi tiết · Thực đơn · Đánh giá →
        </button>
        <div className="venue-footer">
          <div>
            <strong>{venue.price}</strong>
            <span>{venue.reviews} đánh giá</span>
          </div>
          <button type="button" className="primary-button small" onClick={() => onBook(venue)}>
            Đặt chỗ
          </button>
        </div>
      </div>
    </article>
  )
}
