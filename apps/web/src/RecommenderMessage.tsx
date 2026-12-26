import RecommenderResults from './RecommenderResults'
import type {
  RecommendationF3Fallback,
  RecommendationItem,
  Venue,
} from '@dinevina/shared'
import type { RecommenderChatMessage } from './recommenderChatTypes'

const timeFormatter = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' })
const dateTimeFormatter = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

function formatTimestamp(timestamp: number): string {
  const value = new Date(timestamp)
  return value.toDateString() === new Date().toDateString()
    ? timeFormatter.format(value)
    : dateTimeFormatter.format(value)
}

export default function RecommenderMessage({
  message,
  loading,
  onRetry,
  onBookItem,
  onInspectVenue,
  onSelectSuggestedTime,
  onApplyF3Fallback,
}: {
  message: RecommenderChatMessage
  loading: boolean
  onRetry: (assistantId: string) => void
  onBookItem: (item: RecommendationItem, date: string, partySize: number) => void
  onInspectVenue: (venue: Venue) => void
  onSelectSuggestedTime: (slotTime: string) => void
  onApplyF3Fallback: (
    filters: RecommendationF3Fallback,
    criteria?: { date?: string; preferredTime?: string },
  ) => void
}) {
  const timestamp = new Date(message.createdAt).toISOString()

  if (message.role === 'user') {
    return (
      <article className="recommender-msg user" data-role="user" aria-label="Bạn">
        <div className="recommender-bubble">{message.text}</div>
        <time className="recommender-msg-time" dateTime={timestamp}>
          {formatTimestamp(message.createdAt)}
        </time>
      </article>
    )
  }

  return (
    <article className="recommender-msg assistant" data-role="assistant" aria-label="Dine AI">
      <div className="recommender-bubble">
        {message.status === 'pending' && (
          <div className="recommender-typing" role="status">
            <span className="recommender-typing-dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span>Đang tìm quán phù hợp cho bạn…</span>
          </div>
        )}
        {message.status === 'error' && (
          <div className="reservation-error recommender-error" role="alert">
            <p>{message.error?.message ?? 'Đã xảy ra lỗi khi tải gợi ý.'}</p>
            <button
              type="button"
              className="outline-button small"
              onClick={() => onRetry(message.id)}
            >
              Thử lại
            </button>
          </div>
        )}
        {message.status === 'done' && message.response && (
          <RecommenderResults
            response={message.response}
            loading={loading}
            onBookItem={onBookItem}
            onInspectVenue={onInspectVenue}
            onSelectSuggestedTime={onSelectSuggestedTime}
            onApplyF3Fallback={onApplyF3Fallback}
          />
        )}
      </div>
      <time className="recommender-msg-time" dateTime={timestamp}>
        {formatTimestamp(message.createdAt)}
      </time>
    </article>
  )
}
