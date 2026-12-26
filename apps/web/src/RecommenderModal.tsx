import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import {
  RecommendationApiError,
  RecommendationTimeoutError,
  ReservationDialog,
  fetchRecommendations,
} from '@dinevina/shared'
import type {
  RecommendationF3Fallback,
  RecommendationItem,
  RecommendationResponse,
  Venue,
} from '@dinevina/shared'
import RecommenderResults from './RecommenderResults'

export default function RecommenderModal({
  onClose,
  onBookItem,
  onInspectVenue,
  onApplyF3Fallback,
}: {
  onClose: () => void
  onBookItem: (item: RecommendationItem, date: string, partySize: number) => void
  onInspectVenue: (venue: Venue) => void
  onApplyF3Fallback: (
    filters: RecommendationF3Fallback,
    criteria?: { date?: string; preferredTime?: string },
  ) => void
}) {
  const [naturalQuery, setNaturalQuery] = useState('')
  const [consentGranted, setConsentGranted] = useState(true)
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [isTimeoutError, setIsTimeoutError] = useState(false)
  const [response, setResponse] = useState<RecommendationResponse | null>(null)
  const requestController = useRef<AbortController | null>(null)

  useEffect(() => {
    return () => {
      requestController.current?.abort()
    }
  }, [])

  async function runRecommendation(override?: { query?: string; time?: string; date?: string }) {
    if (loading) return
    const query = (override?.query ?? naturalQuery).trim()
    if (!query) {
      setErrorMessage('Hãy mô tả nhu cầu của bạn (VD: khu vực, món ăn, số người, giờ hoặc ngân sách).')
      setIsTimeoutError(false)
      return
    }
    if (!consentGranted) {
      setErrorMessage(
        'Vui lòng tích đồng ý xử lý sở thích phiên để nhận gợi ý, hoặc chuyển sang bộ lọc tìm kiếm.',
      )
      setIsTimeoutError(false)
      return
    }

    requestController.current?.abort()
    const controller = new AbortController()
    requestController.current = controller
    setLoading(true)
    setErrorMessage('')
    setIsTimeoutError(false)
    try {
      const data = await fetchRecommendations(
        {
          consent_granted: true,
          natural_query: query,
          reserved_time: override?.time,
          reserved_date: override?.date,
          limit: 6,
        },
        controller.signal,
      )
      if (!controller.signal.aborted) setResponse(data)
    } catch (error) {
      if (controller.signal.aborted) return
      if (error instanceof RecommendationTimeoutError) {
        setErrorMessage(error.message)
        setIsTimeoutError(true)
      } else if (error instanceof RecommendationApiError) {
        setErrorMessage(error.message)
      } else {
        setErrorMessage(
          'Dịch vụ gợi ý gặp sự cố kết nối. Bạn có thể chuyển sang tìm kiếm bằng bộ lọc thủ công.',
        )
      }
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void runRecommendation()
  }

  return (
    <ReservationDialog
      label="Gợi ý nhà hàng thông minh"
      className="feature-modal recommender-modal recommender-chat-only"
      busy={loading}
      onClose={onClose}
    >
      <header className="feature-modal-header recommender-chat-header">
        <p className="eyebrow">Dine AI</p>
        <h2>Trợ lý chọn quán đúng gu</h2>
      </header>

      <div className="feature-modal-body recommender-body">
        <form className="recommender-form" onSubmit={handleSubmit}>
          <div className="recommender-chat-bar">
            <input
              type="text"
              aria-label="Bạn muốn ăn gì hôm nay?"
              maxLength={400}
              value={naturalQuery}
              onChange={(event) => setNaturalQuery(event.target.value)}
              placeholder="Tìm quán Việt ở Quận 1 cho 4 người lúc 19:00 ngày mai, dưới 300k..."
            />
            <button type="submit" className="primary-button" disabled={loading}>
              {loading ? 'Đang tìm quán phù hợp…' : 'Nhận gợi ý ngay'}
            </button>
          </div>

          <div className="recommender-meta-row">
            <label className="recommender-checkbox recommender-consent-inline">
              <input
                type="checkbox"
                aria-label="Tôi đồng ý để DineVina xử lý nội dung câu hỏi trong phiên hiện tại"
                checked={consentGranted}
                onChange={(event) => {
                  setConsentGranted(event.target.checked)
                  if (event.target.checked) {
                    setErrorMessage('')
                    setIsTimeoutError(false)
                  }
                }}
              />
              <span>Đồng ý xử lý trong phiên (không lưu lịch sử)</span>
            </label>

            <button
              type="button"
              className="recommender-text-link"
              onClick={() =>
                onApplyF3Fallback(
                  response?.f3_fallback_filters ?? {
                    q: naturalQuery.trim() || null,
                    district: null,
                    cuisine: null,
                    min_budget: null,
                    max_budget: null,
                    party_size: 2,
                    amenity: null,
                  },
                  response
                    ? {
                        date: response.parsed_intent.reserved_date,
                        preferredTime: response.parsed_intent.reserved_time ?? '',
                      }
                    : undefined,
                )
              }
            >
              Dùng bộ lọc thông thường
            </button>
          </div>

          {errorMessage && (
            <div className="reservation-error" role="alert">
              <p>{errorMessage}</p>
              {isTimeoutError && (
                <button
                  type="button"
                  className="outline-button small"
                  onClick={() => void runRecommendation()}
                >
                  Thử lại
                </button>
              )}
            </div>
          )}
        </form>

        {response && (
          <RecommenderResults
            response={response}
            loading={loading}
            onBookItem={onBookItem}
            onInspectVenue={onInspectVenue}
            onSelectSuggestedTime={(slotTime) => {
              void runRecommendation({
                time: slotTime,
                date: response.parsed_intent.reserved_date,
              })
            }}
            onApplyF3Fallback={onApplyF3Fallback}
          />
        )}
      </div>
    </ReservationDialog>
  )
}
