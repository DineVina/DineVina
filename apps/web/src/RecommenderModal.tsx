import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ReservationDialog } from '@dinevina/shared'
import type {
  RecommendationF3Fallback,
  RecommendationItem,
  Venue,
} from '@dinevina/shared'
import RecommenderMessage from './RecommenderMessage'
import { QUICK_PROMPTS } from './recommenderFallback'
import { useRecommenderConversation } from './useRecommenderConversation'

export default function RecommenderModal({
  customerId = '',
  onClose,
  onBookItem,
  onInspectVenue,
  onApplyF3Fallback,
}: {
  customerId?: string
  onClose: () => void
  onBookItem: (item: RecommendationItem, date: string, partySize: number) => void
  onInspectVenue: (venue: Venue) => void
  onApplyF3Fallback: (
    filters: RecommendationF3Fallback,
    criteria?: { date?: string; preferredTime?: string },
  ) => void
}) {
  const [draft, setDraft] = useState('')
  const threadRef = useRef<HTMLDivElement | null>(null)
  const {
    messages,
    activeContext,
    latestResponse,
    loading,
    inputError,
    consentGranted,
    changeConsent,
    sendMessage,
    retryMessage,
    clearConversation,
  } = useRecommenderConversation(customerId)

  useEffect(() => {
    const node = threadRef.current
    if (node) node.scrollTop = node.scrollHeight
  }, [messages])

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (sendMessage(draft)) setDraft('')
  }

  function submitQuickPrompt(prompt: string) {
    if (sendMessage(prompt)) setDraft('')
  }

  function selectSuggestedTime(slotTime: string) {
    sendMessage(`Lúc ${slotTime}`)
  }

  function handleF3Fallback() {
    let latestQuery = draft.trim()
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      const message = messages[index]
      if (message.role === 'user') {
        latestQuery = message.text
        break
      }
    }
    const filters: RecommendationF3Fallback = latestResponse?.f3_fallback_filters ?? {
      q: latestQuery || null,
      district: null,
      cuisine: null,
      min_budget: null,
      max_budget: null,
      party_size: 2,
      amenity: null,
    }
    const intent = latestResponse?.parsed_intent ?? activeContext
    onApplyF3Fallback(
      filters,
      intent
        ? { date: intent.reserved_date, preferredTime: intent.reserved_time ?? '' }
        : undefined,
    )
  }

  return (
    <ReservationDialog
      label="Gợi ý nhà hàng thông minh"
      className="feature-modal recommender-modal recommender-chat-only"
      busy={loading}
      onClose={onClose}
    >
      <header className="feature-modal-header recommender-chat-header">
        <div className="recommender-header-row">
          <div>
            <p className="eyebrow">Dine AI</p>
            <h2>Trợ lý chọn quán đúng gu</h2>
          </div>
          <button
            type="button"
            className="outline-button small recommender-clear-button"
            onClick={clearConversation}
            disabled={messages.length === 0}
          >
            Xóa cuộc trò chuyện
          </button>
        </div>
      </header>

      <div className="feature-modal-body recommender-body">
        {messages.length === 0 ? (
          <section className="recommender-welcome" aria-label="Bắt đầu trò chuyện với Dine AI">
            <p className="recommender-welcome-title">Xin chào! Mình là Dine AI.</p>
            <p>
              Mô tả khu vực, món ăn, số người, giờ và ngân sách để nhận gợi ý từ nhà hàng đã
              duyệt. Bạn có thể nhắn tiếp để đổi tiêu chí, ví dụ “đổi sang Quận 3” hoặc “dưới
              200k thôi”.
            </p>
            <div
              className="recommender-quick-chips"
              role="group"
              aria-label="Gợi ý câu hỏi mẫu"
            >
              {QUICK_PROMPTS.slice(0, 3).map((prompt) => (
                <button
                  type="button"
                  key={prompt}
                  className="outline-button small"
                  disabled={loading}
                  onClick={() => submitQuickPrompt(prompt)}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </section>
        ) : (
          <div
            className="recommender-thread"
            ref={threadRef}
            role="log"
            aria-live="polite"
            aria-label="Cuộc trò chuyện với Dine AI"
          >
            {messages.map((message) => (
              <RecommenderMessage
                key={message.id}
                message={message}
                loading={loading}
                onRetry={retryMessage}
                onBookItem={onBookItem}
                onInspectVenue={onInspectVenue}
                onSelectSuggestedTime={selectSuggestedTime}
                onApplyF3Fallback={onApplyF3Fallback}
              />
            ))}
          </div>
        )}

        <form className="recommender-form recommender-composer" onSubmit={handleSubmit}>
          <div className="recommender-chat-bar">
            <input
              type="text"
              aria-label="Bạn muốn ăn gì hôm nay?"
              maxLength={400}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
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
                aria-label="Tôi đồng ý để DineVina xử lý nội dung câu hỏi trong phiên hiện tại; lịch sử chỉ lưu trên thiết bị này"
                checked={consentGranted}
                onChange={(event) => changeConsent(event.target.checked)}
              />
              <span>
                Đồng ý xử lý trong phiên · Lịch sử chỉ lưu trên thiết bị này và có thể xóa bất
                cứ lúc nào
              </span>
            </label>

            <button
              type="button"
              className="recommender-text-link"
              onClick={handleF3Fallback}
            >
              Dùng bộ lọc thông thường
            </button>
          </div>

          {inputError && (
            <div className="reservation-error" role="alert">
              <p>{inputError}</p>
            </div>
          )}
        </form>
      </div>
    </ReservationDialog>
  )
}
