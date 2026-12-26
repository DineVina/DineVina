import { mapSummaryToVenue } from '@dinevina/shared'
import { venueCover } from './venueCover'
import type {
  RecommendationF3Fallback,
  RecommendationItem,
  RecommendationResponse,
  Venue,
} from '@dinevina/shared'

const modeLabel: Record<RecommendationResponse['explanation_mode'], string> = {
  deterministic: 'Xếp hạng xác định · Dữ liệu đã duyệt',
  llm_grounded: 'AI diễn giải · Đã đối chiếu dữ liệu',
  rule_based_fallback: 'Gợi ý theo luật · Tự động dự phòng',
}

export default function RecommenderResults({
  response,
  loading = false,
  onBookItem,
  onInspectVenue,
  onSelectSuggestedTime,
  onApplyF3Fallback,
}: {
  response: RecommendationResponse
  loading?: boolean
  onBookItem: (item: RecommendationItem, date: string, partySize: number) => void
  onInspectVenue: (venue: Venue) => void
  onSelectSuggestedTime: (slotTime: string) => void
  onApplyF3Fallback: (
    filters: RecommendationF3Fallback,
    criteria?: { date?: string; preferredTime?: string },
  ) => void
}) {
  const { items, parsed_intent: intent } = response
  const intentTags: string[] = [
    intent.district,
    intent.cuisine,
    intent.max_budget_vnd && intent.min_budget_vnd
      ? `${intent.min_budget_vnd.toLocaleString('vi-VN')}–${intent.max_budget_vnd.toLocaleString('vi-VN')} đ`
      : intent.max_budget_vnd
        ? `≤ ${intent.max_budget_vnd.toLocaleString('vi-VN')} đ`
        : intent.min_budget_vnd
          ? `≥ ${intent.min_budget_vnd.toLocaleString('vi-VN')} đ`
          : null,
    intent.occasion,
    ...intent.amenities,
  ].filter((value): value is string => Boolean(value))

  return (
    <section className="recommender-results" aria-live="polite" aria-label="Kết quả gợi ý nhà hàng">
      <div className="recommender-status-bar">
        <span className="recommender-mode-pill">{modeLabel[response.explanation_mode]}</span>
        <span>
          {response.total_eligible} nhà hàng đủ điều kiện · {intent.party_size} khách · {intent.reserved_date}
          {intent.reserved_time ? ` · ${intent.reserved_time}` : ''}
        </span>
      </div>

      {intentTags.length > 0 && (
        <div className="recommender-badges" aria-label="Tiêu chí hệ thống đã hiểu">
          {intentTags.map((tag) => (
            <span key={tag}>{tag}</span>
          ))}
        </div>
      )}

      {response.notice && (
        <div
          className={`recommender-notice ${items.length === 0 ? 'empty' : 'relaxed'}`}
          role={items.length === 0 ? 'status' : 'note'}
        >
          <p>{response.notice}</p>
          {response.relaxed_constraints.length > 0 && (
            <p className="recommender-relaxed-list">
              Tiêu chí đã nới: <b>{response.relaxed_constraints.join(', ')}</b> (giữ nguyên điều kiện đã duyệt &amp; chỗ trống).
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
                    src={venueCover(venueModel)}
                    alt={`Không gian ${item.venue.name}`}
                    loading="lazy"
                  />
                  <span className="recommender-rank-badge">#{item.rank}</span>
                </div>
                <div className="recommender-card-body">
                  <div className="recommender-card-head">
                    <div>
                      <p className="venue-type">{item.venue.cuisine} · {item.venue.district}</p>
                      <h3>{item.venue.name}</h3>
                    </div>
                    <div className="recommender-score-box">
                      <b>{Math.round(item.score)}/100</b>
                      <span>★ {item.venue.rating.toFixed(1)}</span>
                    </div>
                  </div>

                  <p className="recommender-explanation">
                    <b>✦ Lý do gợi ý:</b> {item.explanation}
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
                      Đặt bàn ({item.recommended_slot})
                    </button>
                    <button
                      type="button"
                      className="outline-button small"
                      onClick={() => onInspectVenue(venueModel)}
                    >
                      Xem chi tiết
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
            <div className="recommender-time-chips" role="group" aria-label="Khung giờ gợi ý lân cận">
              <span>Thử đổi sang khung giờ còn chỗ:</span>
              {response.suggested_times.map((slotTime) => (
                <button
                  type="button"
                  key={slotTime}
                  className="outline-button small"
                  disabled={loading}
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
            onClick={() =>
              onApplyF3Fallback(response.f3_fallback_filters, {
                date: intent.reserved_date,
                preferredTime: intent.reserved_time ?? '',
              })
            }
          >
            Chuyển sang tìm kiếm với bộ lọc gần nhất
          </button>
        </div>
      )}
    </section>
  )
}
