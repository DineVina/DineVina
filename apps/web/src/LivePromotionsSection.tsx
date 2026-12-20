import { useEffect, useState } from 'react'
import { fetchPublicPromotions, localizeDistrict } from '@dinevina/shared'
import type { PublicPromotion } from '@dinevina/shared'
import { useT } from './i18n'

export default function LivePromotionsSection({
  onSelectPromotion,
}: {
  onSelectPromotion: (promo: PublicPromotion) => void
}) {
  const { locale, t } = useT()
  const [items, setItems] = useState<PublicPromotion[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    fetchPublicPromotions({ pageSize: 6 }, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) setItems(res.items)
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setItems([])
          setError(err instanceof Error && err.message ? err.message : t('livePromo.error'))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [t])

  return (
    <section className="live-promos-section content-width" aria-labelledby="live-promos-heading">
      <div className="section-heading">
        <div>
          <p className="eyebrow">{t('livePromo.eyebrow')}</p>
          <h2 id="live-promos-heading">{t('livePromo.title')}</h2>
          <p>{t('livePromo.subtitle')}</p>
        </div>
        <span className="result-count">
          {loading ? t('livePromo.loadingCount') : t('livePromo.count', { count: items.length })}
        </span>
      </div>

      {loading ? (
        <div className="empty-inline" role="status">{t('livePromo.loading')}</div>
      ) : error ? (
        <div className="empty-inline" role="alert">{error}</div>
      ) : items.length === 0 ? (
        <div className="empty-inline" role="status">{t('livePromo.empty')}</div>
      ) : (
        <div className="live-promo-grid">
          {items.map((promo) => (
            <article className="live-promo-card" key={promo.id}>
              <div className="live-promo-media">
                <img
                  src={promo.image_url || promo.venue_cover_image || 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=900&q=80'}
                  alt={t('livePromo.imgAlt', { title: promo.title, venue: promo.venue_name })}
                  loading="lazy"
                />
                {promo.discount_label && (
                  <span className="live-promo-discount">{promo.discount_label}</span>
                )}
              </div>
              <div className="live-promo-body">
                <p className="live-promo-venue">{promo.venue_name} · {localizeDistrict(promo.venue_district, locale)}</p>
                <h3>{promo.title}</h3>
                {promo.description && <p className="live-promo-desc">{promo.description}</p>}
                {promo.conditions && (
                  <p className="live-promo-conditions"><b>{t('livePromo.conditions')}</b> {promo.conditions}</p>
                )}
                <div className="live-promo-footer">
                  <span>{t('livePromo.expires', { date: promo.ends_at_vn })}</span>
                  <button
                    type="button"
                    className="detail-link"
                    onClick={() => onSelectPromotion(promo)}
                  >
                    {t('livePromo.viewVenue')}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
