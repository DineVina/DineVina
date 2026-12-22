import {
  RESERVATION_CANCELLATION_HOURS,
  formatBookingDate,
  formatVnTimestamp,
  getActorRoleLabel,
  getStatusMeta,
} from '@dinevina/shared'
import type { StaffReservation } from '@dinevina/shared'

export default function AdminAuditDetail({
  selectedId,
  detailLoading,
  detailError,
  detail,
  onRetry,
}: {
  selectedId: string | null
  detailLoading: boolean
  detailError: string
  detail: StaffReservation | null
  onRetry: () => void
}) {
  return (
    <aside className="av2-panel av2-audit" aria-label="Chi tiết kiểm toán đặt bàn">
      <div className="av2-audit-head">
        <h2>Lịch sử trạng thái</h2>
        <span className="av2-chip-note muted">Bất biến · chỉ đọc</span>
      </div>

      {!selectedId ? (
        <p className="av2-empty">
          Chọn một đơn đặt bàn bên trái để xem chi tiết và toàn bộ lịch sử thay đổi trạng thái.
        </p>
      ) : detailLoading ? (
        <p className="av2-empty" role="status">
          Đang tải chi tiết kiểm toán…
        </p>
      ) : detailError ? (
        <div className="staff-alert error" role="alert">
          <span>! {detailError}</span>
          <button type="button" className="outline-button" onClick={onRetry}>
            Thử lại
          </button>
        </div>
      ) : detail ? (
        <div className="av2-audit-body">
          <h3>
            Đơn {detail.reservation_code} · {detail.venue_name || detail.venue_id} · {detail.party_size} khách ·{' '}
            {formatBookingDate(detail.reserved_date)} {detail.reserved_time}
          </h3>
          <span className={`staff-badge ${getStatusMeta(detail.status).tone}`}>
            {getStatusMeta(detail.status).label}
          </span>

          <ol className="av2-timeline" aria-label={`Lịch sử trạng thái bất biến (${detail.status_history.length} sự kiện)`}>
            {detail.status_history.map((entry) => (
              <li key={entry.id} className={`tone-${getStatusMeta(entry.to_state).tone}`}>
                <b>
                  {entry.from_state ? getStatusMeta(entry.from_state).label : '—'} › {getStatusMeta(entry.to_state).label}
                </b>
                <span>
                  {getActorRoleLabel(entry.actor_role)} · {entry.actor_id} · {formatVnTimestamp(entry.created_at)}
                </span>
                {entry.reason && <p>Lý do: “{entry.reason}”</p>}
              </li>
            ))}
          </ol>

          <dl className="av2-audit-meta">
            <div><dt>ID bản ghi</dt><dd><code>{detail.id}</code></dd></div>
            <div><dt>Nhà hàng</dt><dd>{detail.venue_name || detail.venue_id} (<code>{detail.venue_id}</code>)</dd></div>
            <div><dt>Khách hàng</dt><dd>{detail.customer_name} · {detail.customer_phone} (<code>{detail.customer_id}</code>)</dd></div>
            <div><dt>Hạn phản hồi đối tác</dt><dd>{formatVnTimestamp(detail.response_deadline)}</dd></div>
            <div><dt>Hạn hủy trực tuyến ({RESERVATION_CANCELLATION_HOURS}h)</dt><dd>{formatVnTimestamp(detail.cancellation_deadline)}</dd></div>
            {detail.special_requests && <div><dt>Yêu cầu thêm</dt><dd>{detail.special_requests}</dd></div>}
          </dl>
        </div>
      ) : null}
    </aside>
  )
}
