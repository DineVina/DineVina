import { useState } from 'react'
import { localizeCuisine, localizeDistrict, localizePriceRange, localizeVenueTag } from '@dinevina/shared'
import type { Venue } from '@dinevina/shared'
import { useT } from './i18n'

export default function VenueCard({
  venue,
  onBook,
  onDetail,
}: {
  venue: Venue
  onBook: (venue: Venue) => void
  onDetail: (venue: Venue) => void
}) {
  const { locale, t } = useT()
  const [saved, setSaved] = useState(false)
  const cityLabel = locale === 'en' ? 'Ho Chi Minh City' : 'TP. Hồ Chí Minh'

  return (
    <article className="venue-card" data-reveal>
      <div className="venue-image-wrap">
        <img
          className="venue-image"
          src={venue.image}
          alt={t('card.imgAlt', { name: venue.name })}
          loading="lazy"
        />
        {venue.deal && <span className="deal-badge">{venue.deal}</span>}
        <button
          type="button"
          className={`save-button ${saved ? 'saved' : ''}`}
          onClick={() => setSaved((value) => !value)}
          aria-pressed={saved}
          aria-label={saved ? t('card.saveRemove', { name: venue.name }) : t('card.saveAdd', { name: venue.name })}
        >
          {saved ? '♥' : '♡'}
        </button>
      </div>
      <div className="venue-content">
        <div className="venue-heading">
          <div>
            <p className="venue-type">{localizeCuisine(venue.cuisine, locale)}</p>
            <h3>{venue.name}</h3>
          </div>
          <span className="rating">★ {venue.rating}</span>
        </div>
        <p className="venue-address">⌖ {localizeDistrict(venue.area, locale)}, {cityLabel}</p>
        <div className="tag-row">
          {venue.tags.map((tag) => <span key={tag}>{localizeVenueTag(tag, locale)}</span>)}
        </div>
        <div className="ai-reason">
          <b>{t('card.aiReasonLabel')}</b>
          <span>
            {locale === 'en' && venue.reason.startsWith('Món nổi bật: ')
              ? t('card.featuredDishes', { dishes: venue.reason.slice('Món nổi bật: '.length) })
              : venue.reason}
          </span>
        </div>
        <button type="button" className="detail-link" onClick={() => onDetail(venue)}>
          {t('card.detailLink')}
        </button>
        <div className="venue-footer">
          <div>
            <strong>{localizePriceRange(venue.price, locale)}</strong>
            <span>{t('card.reviews', { count: venue.reviews })}</span>
          </div>
          <button type="button" className="primary-button small" onClick={() => onBook(venue)}>
            {t('card.book')}
          </button>
        </div>
      </div>
    </article>
  )
}
