import { useState } from 'react'
import type { Venue } from '@dinevina/shared'
import { venueCover } from './venueCover'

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
          src={venueCover(venue)}
          alt={`Không gian ${venue.name}`}
          loading="lazy"
        />
        {venue.deal && <span className="deal-badge">{venue.deal}</span>}
        <span className="rating">
          ★ {venue.rating} <small>({venue.reviews})</small>
        </span>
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
        <h3>{venue.name}</h3>
        <div className="venue-meta">
          <p className="venue-type">{venue.cuisine}, {venue.area}</p>
          <strong className="venue-price">{venue.price}</strong>
        </div>
        <div className="tag-row">
          {venue.tags.map((tag) => <span key={tag}>{tag}</span>)}
        </div>
        <p className="ai-reason">
          <span aria-hidden="true">✦</span>
          <span><b>Phù hợp trải nghiệm:</b> {venue.reason}</span>
        </p>
        <div className="venue-footer">
          <button type="button" className="detail-link" onClick={() => onDetail(venue)}>
            Xem chi tiết, thực đơn và đánh giá
          </button>
          <button type="button" className="primary-button small" onClick={() => onBook(venue)}>
            Đặt chỗ
          </button>
        </div>
      </div>
    </article>
  )
}
