import { localizeCuisine, localizeDistrict, mapSummaryToVenue } from '@dinevina/shared'
import type {
  RecommendationF3Fallback,
  RecommendationItem,
  RecommendationResponse,
  Venue,
} from '@dinevina/shared'
import { useT } from './i18n'

export default function RecommenderResults({
  response,
  onBookItem,
  onInspectVenue,
  onSelectSuggestedTime,
  onApplyF3Fallback,
}: {
  response: RecommendationResponse
  onBookItem: (item: RecommendationItem, date: string, partySize: number) => void
  onInspectVenue: (venue: Venue) => void
  onSelectSuggestedTime: (slotTime: string) => void
  onApplyF3Fallback: (filters: RecommendationF3Fallback) => void
}) {
  const { locale, t } = useT()
  const { items, parsed_intent: intent } = response
  const modeLabel: Record<RecommendationResponse['explanation_mode'], string> = {
    deterministic: t('rec.modeDeterministic'),
    llm_grounded: t('rec.modeLlm'),
    rule_based_fallback: t('rec.modeFallback'),
  }

  return (
    <section className="recommender-results" aria-live="polite" aria-label={t('rec.resultsLabel')}>
      <div className="recommender-status-bar">
        <span className="recommender-mode-pill">{modeLabel[response.explanation_mode]}</span>
        <span>
          {t('rec.eligibleSummary', { count: response.total_eligible, guests: intent.party_size, date: intent.reserved_date })}
          {intent.reserved_time ? ` · ${intent.reserved_time}` : ''}
        </span>
      </div>

      {response.notice && (
        <div
          className={`recommender-notice ${items.length === 0 ? 'empty' : 'relaxed'}`}
          role={items.length === 0 ? 'status' : 'note'}
        >
          <p>{response.notice}</p>
          {response.relaxed_constraints.length > 0 && (
            <p className="recommender-relaxed-list">
              {t('rec.relaxed')} <b>{response.relaxed_constraints.join(', ')}</b> {t('rec.relaxedNote')}
            </p>
          )}
        </div>
      )}

      {items.length > 0 ? (
        <div className="recommender-card-list">
          {items.map((item) => {
            const venueModel = mapSummaryToVenue(item.venue)
            return (
              <article className="recommender-card" key={item.venue.id}>
                <div className="recommender-card-media">
                  <img
                    src={venueModel.image}
                    alt={t('card.imgAlt', { name: item.venue.name })}
                    loading="lazy"
                  />
                  <span className="recommender-rank-badge">#{item.rank}</span>
                </div>
                <div className="recommender-card-body">
                  <div className="recommender-card-head">
                    <div>
                      <p className="venue-type">{localizeCuisine(item.venue.cuisine, locale)} · {localizeDistrict(item.venue.district, locale)}</p>
                      <h3>{item.venue.name}</h3>
                    </div>
                    <div className="recommender-score-box">
                      <b>{Math.round(item.score)}/100</b>
                      <span>★ {item.venue.rating.toFixed(1)}</span>
                    </div>
                  </div>

                  <p className="recommender-explanation">
                    <b>{t('rec.reasonLabel')}</b> {item.explanation}
                  </p>

                  <div className="recommender-badges">
                    {item.factual_badges.map((badge) => (
                      <span key={badge}>{badge}</span>
                    ))}
                  </div>

                  <p className="recommender-snapshot-note">
                    {item.availability_snapshot.snapshot_note}
                  </p>

                  <div className="recommender-card-actions">
                    <button
                      type="button"
                      className="primary-button small"
                      onClick={() => onBookItem(item, intent.reserved_date, intent.party_size)}
                    >
                      {t('rec.bookSlot', { slot: item.recommended_slot })}
                    </button>
                    <button
                      type="button"
                      className="outline-button small"
                      onClick={() => onInspectVenue(venueModel)}
                    >
                      {t('rec.inspectVenue')}
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      ) : (
        <div className="recommender-empty-fallback">
          {response.suggested_times.length > 0 && (
            <div className="recommender-time-chips" role="group" aria-label={t('rec.nearbyTimesLabel')}>
              <span>{t('rec.tryTime')}</span>
              {response.suggested_times.map((slotTime) => (
                <button
                  type="button"
                  key={slotTime}
                  className="outline-button small"
                  onClick={() => onSelectSuggestedTime(slotTime)}
                >
                  {slotTime}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            className="primary-button"
            onClick={() => onApplyF3Fallback(response.f3_fallback_filters)}
          >
            {t('rec.fallbackBtn')}
          </button>
        </div>
      )}
    </section>
  )
}
