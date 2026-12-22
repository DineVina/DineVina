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
    <aside className="admin-detail-column" aria-label="Chi tiết kiểm toán đặt bàn">
      {!selectedId ? (
        <div className="staff-empty">
          Chọn một đơn đặt bàn bên trái để xem chi tiết và toàn bộ lịch sử thay đổi trạng thái.
        </div>
      ) : detailLoading ? (
        <p className="staff-empty" role="status">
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
        <div className="admin-audit-detail">
          <div className="staff-card-title-row">
            <h4>Đơn {detail.reservation_code}</h4>
            <span className={`staff-badge ${getStatusMeta(detail.status).tone}`}>
              {getStatusMeta(detail.status).label}
            </span>
          </div>

          <dl className="admin-audit-meta">
            <div>
              <dt>ID bản ghi</dt>
              <dd><code>{detail.id}</code></dd>
            </div>
            <div>
              <dt>Nhà hàng</dt>
              <dd>{detail.venue_name || detail.venue_id} (<code>{detail.venue_id}</code>)</dd>
            </div>
            <div>
              <dt>Khách hàng</dt>
              <dd>
                {detail.customer_name} · {detail.customer_phone} (<code>{detail.customer_id}</code>)
              </dd>
            </div>
            <div>
              <dt>Lịch đặt</dt>
              <dd>
                {formatBookingDate(detail.reserved_date)} lúc {detail.reserved_time} ·{' '}
                {detail.party_size} khách
              </dd>
            </div>
            <div>
              <dt>Hạn phản hồi đối tác</dt>
              <dd>{formatVnTimestamp(detail.response_deadline)}</dd>
            </div>
            <div>
              <dt>Hạn hủy trực tuyến ({RESERVATION_CANCELLATION_HOURS}h)</dt>
              <dd>{formatVnTimestamp(detail.cancellation_deadline)}</dd>
            </div>
            {detail.special_requests && (
              <div>
                <dt>Yêu cầu thêm</dt>
                <dd>{detail.special_requests}</dd>
              </div>
            )}
          </dl>

          <div className="staff-history-box">
            <h5>Lịch sử trạng thái bất biến ({detail.status_history.length} sự kiện)</h5>
            <ol className="staff-timeline">
              {detail.status_history.map((entry) => (
                <li key={entry.id}>
                  <div className="staff-timeline-head">
                    <b>
                      {entry.from_state ? `${getStatusMeta(entry.from_state).label} → ` : ''}
                      {getStatusMeta(entry.to_state).label}
                    </b>
                    <span>
                      {formatVnTimestamp(entry.created_at)} ·{' '}
                      {getActorRoleLabel(entry.actor_role)} (<code>{entry.actor_id}</code>)
                    </span>
                  </div>
                  {entry.reason && <p>{entry.reason}</p>}
                </li>
              ))}
            </ol>
          </div>
        </div>
      ) : null}
    </aside>
  )
}
