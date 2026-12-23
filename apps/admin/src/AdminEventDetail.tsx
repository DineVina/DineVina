import { useId } from 'react'
import {
  eventActionLabel,
  eventStatusLabel,
  eventStatusTone,
  formatBookingDate,
  formatVnd,
  getActorRoleLabel,
} from '@dinevina/shared'
import type { EventInquiry } from '@dinevina/shared'

export default function AdminEventDetail({
  event,
  reason,
  busy,
  onReasonChange,
  onDecide,
}: {
  event: EventInquiry
  reason: string
  busy: boolean
  onReasonChange: (value: string) => void
  onDecide: (decision: 'approve' | 'reject') => void
}) {
  const reasonId = useId()

  return (
    <article className="av2-panel av2-detail event-detail-card" aria-label={`Yêu cầu tiệc ${event.inquiry_code}`}>
      <div className="av2-detail-head">
        <div>
          <p className="av2-overline">
            {event.venue_name} · Khách: {event.customer_name} ({event.customer_id})
          </p>
          <h2>{event.occasion} · {event.inquiry_code}</h2>
        </div>
        <div className="av2-badges">
          <span className={`staff-badge ${eventStatusTone(event.status)}`}>{eventStatusLabel(event.status)}</span>
        </div>
      </div>

      <dl className="av2-kv">
        <div><dt>Ngày giờ</dt><dd>{formatBookingDate(event.preferred_date)} {event.preferred_time}</dd></div>
        <div><dt>Số khách</dt><dd>{event.party_size} khách</dd></div>
        <div><dt>Ngân sách</dt><dd>{formatVnd(event.budget_min_vnd)} – {formatVnd(event.budget_max_vnd)}</dd></div>
        <div><dt>Phiên bản</dt><dd>v{event.version}</dd></div>
      </dl>

      {event.proposals.length > 0 && (
        <section className="av2-soft-box" aria-label="Lịch sử báo giá">
          <p className="av2-overline muted">Lịch sử báo giá ({event.proposals.length})</p>
          {event.proposals.map((p) => (
            <div key={p.id} className={`av2-proposal${p.is_expired ? ' expired' : ''}`}>
              <div className="av2-proposal-head">
                <b>v{p.version} · {p.area}{p.is_expired ? ' (hết hạn)' : ''}</b>
                <b>{formatVnd(p.price_vnd)}</b>
              </div>
              <p>{p.menu_summary}</p>
              <small>{formatBookingDate(p.event_date)} {p.start_time}–{p.end_time} · {p.seats_to_reserve} ghế</small>
            </div>
          ))}
        </section>
      )}

      {event.allocations.length > 0 && (
        <section className="av2-soft-box" aria-label="Khung giờ giữ chỗ">
          <p className="av2-overline muted">Khung giờ giữ chỗ</p>
          <div className="av2-pills">
            {event.allocations.map((a) => (
              <span key={a.id} className={`av2-pill${a.status === 'Released' ? ' released' : ''}`}>
                {formatBookingDate(a.slot_date)} {a.slot_time} · {a.seats_reserved} ghế ({a.status === 'Active' ? 'Đang giữ' : 'Đã nhả'})
              </span>
            ))}
          </div>
        </section>
      )}

      {event.cancellation_pending && (
        <section className="av2-reason av2-cancel-box" aria-label="Duyệt yêu cầu hủy tiệc">
          <p className="av2-note warning">
            Yêu cầu hủy từ <b>{getActorRoleLabel(event.cancellation_requested_role ?? '')}</b>: {event.cancellation_reason}
          </p>
          <label htmlFor={reasonId}>Lý do quyết định của quản trị viên</label>
          <textarea
            id={reasonId}
            rows={2}
            value={reason}
            onChange={(e) => onReasonChange(e.target.value)}
            placeholder="Nhập lý do duyệt hoặc từ chối..."
          />
          <div className="av2-reason-actions">
            <button type="button" className="av2-btn av2-btn-danger" disabled={busy || !reason.trim()} onClick={() => onDecide('reject')}>
              Từ chối hủy
            </button>
            <button type="button" className="av2-btn av2-btn-success" disabled={busy || !reason.trim()} onClick={() => onDecide('approve')}>
              Duyệt hủy & nhả chỗ
            </button>
          </div>
        </section>
      )}

      <section className="av2-soft-box" aria-label="Nhật ký kiểm toán">
        <p className="av2-overline muted">Nhật ký kiểm toán</p>
        {event.activities.length === 0 && <p className="av2-pager-note">Chưa có hoạt động nào được ghi nhận.</p>}
        <ul className="av2-log event-timeline">
          {event.activities.map((a) => (
            <li key={a.id}>
              <b>{eventActionLabel(a.action)} ({getActorRoleLabel(a.actor_role)})</b>
              {a.message && <p>{a.message}</p>}
              <small>{new Date(a.created_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</small>
            </li>
          ))}
        </ul>
      </section>
    </article>
  )
}
