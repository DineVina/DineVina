import {
  RESERVATION_RESPONSE_MINUTES,
  formatBookingDate,
  formatVnTimestamp,
  getActorRoleLabel,
  getStatusMeta,
} from '@dinevina/shared'
import type { StaffReservation } from '@dinevina/shared'
import type { ReasonActionMode } from './PartnerReasonCard'

export default function PartnerReservationCard({
  item,
  venueLabel,
  isBusy,
  isExpanded,
  onQuickAction,
  onOpenReason,
  onToggleExpand,
}: {
  item: StaffReservation
  venueLabel: string
  isBusy: boolean
  isExpanded: boolean
  onQuickAction: (item: StaffReservation, action: 'confirm' | 'check-in') => void
  onOpenReason: (item: StaffReservation, mode: ReasonActionMode) => void
  onToggleExpand: () => void
}) {
  const meta = getStatusMeta(item.status)

  return (
    <article className="staff-reservation-card">
      <div className="staff-card-top">
        <div>
          <div className="staff-card-title-row">
            <h4>
              {item.reservation_code} · {venueLabel}
            </h4>
            <span className={`staff-badge ${meta.tone}`}>{meta.label}</span>
          </div>
          <p className="staff-meta-line">
            <b>{item.customer_name}</b> ({item.customer_phone}) ·{' '}
            <b>
              {formatBookingDate(item.reserved_date)} lúc {item.reserved_time}
            </b>{' '}
            · <b>{item.party_size} khách</b>
          </p>
          {item.special_requests && (
            <p className="staff-note-line">Ghi chú: {item.special_requests}</p>
          )}
          <p className="staff-deadline-line">
            {item.status === 'Pending confirmation'
              ? `Hạn phản hồi ${RESERVATION_RESPONSE_MINUTES}p: ${formatVnTimestamp(item.response_deadline)}`
              : `Cập nhật lúc: ${formatVnTimestamp(item.updated_at)}`}
          </p>
        </div>

        <div className="staff-card-actions">
          {item.status === 'Pending confirmation' && (
            <>
              <button
                type="button"
                className="primary-button small"
                disabled={isBusy}
                onClick={() => onQuickAction(item, 'confirm')}
              >
                {isBusy ? 'Đang gửi…' : 'Xác nhận'}
              </button>
              <button
                type="button"
                className="outline-button danger"
                disabled={isBusy}
                onClick={() => onOpenReason(item, 'decline')}
              >
                Từ chối
              </button>
            </>
          )}

          {item.status === 'Confirmed' && (
            <>
              <button
                type="button"
                className="primary-button small"
                disabled={isBusy}
                onClick={() => onQuickAction(item, 'check-in')}
              >
                Check-in
              </button>
              <button
                type="button"
                className="outline-button"
                disabled={isBusy}
                onClick={() => onOpenReason(item, 'no-show')}
              >
                Khách không đến
              </button>
              <button
                type="button"
                className="outline-button danger"
                disabled={isBusy}
                onClick={() => onOpenReason(item, 'cancel')}
              >
                Hủy vận hành
              </button>
            </>
          )}

          <button
            type="button"
            className="outline-button"
            aria-expanded={isExpanded}
            onClick={onToggleExpand}
          >
            {isExpanded ? 'Ẩn lịch sử' : `Lịch sử (${item.status_history.length})`}
          </button>
        </div>
      </div>

      {isExpanded && (
        <div className="staff-history-box">
          <h5>Nhật ký chuyển trạng thái ({item.status_history.length} bản ghi)</h5>
          <ol className="staff-timeline">
            {item.status_history.map((entry) => (
              <li key={entry.id}>
                <div className="staff-timeline-head">
                  <b>
                    {entry.from_state ? `${getStatusMeta(entry.from_state).label} → ` : ''}
                    {getStatusMeta(entry.to_state).label}
                  </b>
                  <span>
                    {formatVnTimestamp(entry.created_at)} ·{' '}
                    {getActorRoleLabel(entry.actor_role)}
                  </span>
                </div>
                {entry.reason && <p>{entry.reason}</p>}
              </li>
            ))}
          </ol>
        </div>
      )}
    </article>
  )
}
