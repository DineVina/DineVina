import { useEffect, useRef } from 'react'
import {
  RESERVATION_RESPONSE_MINUTES,
  formatBookingDate,
  formatVnTimestamp,
  getActorRoleLabel,
  getStatusMeta,
} from '@dinevina/shared'
import type { StaffReservation } from '@dinevina/shared'
import type { ReasonActionMode } from './PartnerReasonCard'

type ActionProps = {
  item: StaffReservation
  isBusy: boolean
  onQuickAction: (item: StaffReservation, action: 'confirm' | 'check-in') => void
  onOpenReason: (item: StaffReservation, mode: ReasonActionMode) => void
}

/** compact: dòng bảng chỉ giữ thao tác chính (như Figma B12); ngăn chi tiết có đủ thao tác. */
function ReservationActions({ item, isBusy, onQuickAction, onOpenReason, compact = false }: ActionProps & { compact?: boolean }) {
  if (item.status === 'Pending confirmation') {
    return (
      <>
        <button type="button" className="primary-button small" disabled={isBusy} onClick={() => onQuickAction(item, 'confirm')}>
          {isBusy ? 'Đang gửi…' : 'Xác nhận'}
        </button>
        <button type="button" className="outline-button danger" disabled={isBusy} onClick={() => onOpenReason(item, 'decline')}>
          Từ chối
        </button>
      </>
    )
  }
  if (item.status === 'Confirmed') {
    return (
      <>
        <button type="button" className="primary-button small pv2-checkin" disabled={isBusy} onClick={() => onQuickAction(item, 'check-in')}>
          Check-in
        </button>
        {!compact && (
          <button type="button" className="outline-button" disabled={isBusy} onClick={() => onOpenReason(item, 'no-show')}>
            Khách không đến
          </button>
        )}
        <button type="button" className="outline-button danger" disabled={isBusy} onClick={() => onOpenReason(item, 'cancel')}>
          Hủy vận hành
        </button>
      </>
    )
  }
  return null
}

/** Một dòng trong bảng hàng chờ (Figma B6/B12); "Xem" mở ngăn chi tiết bên phải. */
export default function PartnerReservationCard({
  item,
  venueLabel,
  isBusy,
  isExpanded,
  onQuickAction,
  onOpenReason,
  onToggleExpand,
}: ActionProps & {
  venueLabel: string
  isExpanded: boolean
  onToggleExpand: () => void
}) {
  const meta = getStatusMeta(item.status)
  const pending = item.status === 'Pending confirmation'
  const closeRef = useRef<HTMLButtonElement>(null)
  const drawerId = `reservation-drawer-${item.id}`

  const toggleRef = useRef(onToggleExpand)
  toggleRef.current = onToggleExpand

  useEffect(() => {
    if (!isExpanded) return
    closeRef.current?.focus()
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && !document.querySelector('.staff-reason-card')) toggleRef.current() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isExpanded])

  return (
    <article className={`staff-reservation-card pv2-res-row${pending ? ' is-pending' : ''}${isExpanded ? ' is-open' : ''}`}>
      <div className="pv2-res-cell pv2-res-code">
        <b>{item.reservation_code}</b>
        <small>{venueLabel}</small>
      </div>
      <div className="pv2-res-cell">
        <b>{item.customer_name}</b>
        <small>
          {item.customer_phone}
          {item.special_requests ? ` · “${item.special_requests}”` : ' · Không có ghi chú'}
        </small>
      </div>
      <div className="pv2-res-cell">
        <b>{formatBookingDate(item.reserved_date)} · {item.reserved_time}</b>
        <small>{item.party_size} khách</small>
      </div>
      <div className="pv2-res-cell pv2-res-status">
        <span className={`staff-badge ${meta.tone}`}>{meta.label}</span>
        <small className={pending ? 'pv2-deadline' : undefined}>
          {pending
            ? `Hạn phản hồi ${formatVnTimestamp(item.response_deadline)}`
            : `Cập nhật ${formatVnTimestamp(item.updated_at)}`}
        </small>
      </div>
      <div className="staff-card-actions pv2-res-actions">
        <ReservationActions compact item={item} isBusy={isBusy} onQuickAction={onQuickAction} onOpenReason={onOpenReason} />
        <button
          type="button"
          className="outline-button pv2-view"
          aria-expanded={isExpanded}
          aria-controls={drawerId}
          onClick={onToggleExpand}
        >
          {isExpanded ? 'Đóng' : 'Xem'}
        </button>
      </div>

      {isExpanded && (
        <>
          <button type="button" className="pv2-drawer-scrim" aria-label="Đóng chi tiết yêu cầu" tabIndex={-1} onClick={onToggleExpand} />
          <div id={drawerId} className="pv2-drawer" role="dialog" aria-modal="true" aria-labelledby={`${drawerId}-title`}>
            <div className="pv2-drawer-head">
              <div>
                <p className="pv2-overline">Yêu cầu {item.reservation_code}</p>
                <h3 id={`${drawerId}-title`}>{item.customer_name}</h3>
                <span className={`status-chip ${meta.tone}`}>{meta.label}</span>
              </div>
              <button ref={closeRef} type="button" className="pv2-drawer-close" aria-label="Đóng" onClick={onToggleExpand}>×</button>
            </div>

            <div className="pv2-drawer-body">
              {pending && (
                <div className="pv2-deadline-box">
                  <b>Phản hồi trong {RESERVATION_RESPONSE_MINUTES} phút</b>
                  <span>Hạn phản hồi: {formatVnTimestamp(item.response_deadline)} · tạo lúc {formatVnTimestamp(item.created_at)}</span>
                </div>
              )}
              <dl className="pv2-info-grid">
                <div><dt>Số điện thoại</dt><dd>{item.customer_phone}</dd></div>
                <div><dt>Ngày đến</dt><dd>{formatBookingDate(item.reserved_date)}</dd></div>
                <div><dt>Giờ</dt><dd>{item.reserved_time}</dd></div>
                <div><dt>Số khách</dt><dd>{item.party_size} người</dd></div>
                <div className="pv2-info-wide"><dt>Nhà hàng</dt><dd>{venueLabel}</dd></div>
              </dl>
              <div className="pv2-note-box">
                <p className="pv2-overline">Yêu cầu đặc biệt</p>
                <p>{item.special_requests ? `“${item.special_requests}”` : 'Không có ghi chú'}</p>
              </div>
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
                        <span>{formatVnTimestamp(entry.created_at)} · {getActorRoleLabel(entry.actor_role)}</span>
                      </div>
                      {entry.reason && <p>{entry.reason}</p>}
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            {(pending || item.status === 'Confirmed') && (
              <div className="pv2-drawer-foot">
                <ReservationActions item={item} isBusy={isBusy} onQuickAction={onQuickAction} onOpenReason={onOpenReason} />
              </div>
            )}
          </div>
        </>
      )}
    </article>
  )
}
