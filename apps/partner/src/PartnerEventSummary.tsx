import { eventActionLabel, formatBookingDate, formatVnd, getActorRoleLabel } from '@dinevina/shared'
import type { EventInquiry } from '@dinevina/shared'

export function PartnerEventSummary({ inquiry, latest }: {
  inquiry: EventInquiry
  latest: EventInquiry['proposals'][number] | null
}) {
  return (
    <>
        <div className="event-meta-grid">
          <div><span>Ngày mong muốn</span><strong>{formatBookingDate(inquiry.preferred_date)} {inquiry.preferred_time}</strong></div>
          <div><span>Số khách</span><strong>{inquiry.party_size} / {inquiry.venue_max_capacity} ghế</strong></div>
          <div><span>Ngân sách</span><strong>{formatVnd(inquiry.budget_min_vnd)} – {formatVnd(inquiry.budget_max_vnd)}</strong></div>
          <div><span>SĐT khách</span><strong>{inquiry.customer_phone}</strong></div>
        </div>

        {inquiry.special_needs && <p><b>Yêu cầu đặc biệt:</b> {inquiry.special_needs}</p>}
        {inquiry.closed_reason && <div className="event-warning-banner"><b>Lý do đóng:</b> {inquiry.closed_reason}</div>}

        {latest && (
          <section className={`event-proposal-box ${latest.is_expired ? 'expired' : ''}`}>
            <div className="record-title">
              <h4>Báo giá hiện hành v{latest.version}</h4>
              <strong>{formatVnd(latest.price_vnd)}</strong>
            </div>
            <p><b>Khu vực:</b> {latest.area} · <b>Thực đơn:</b> {latest.menu_summary}</p>
            <p>
              <b>Khung giữ chỗ:</b> {formatBookingDate(latest.event_date)} · {latest.start_time}–{latest.end_time} ·{' '}
              <b>{latest.seats_to_reserve} ghế</b>
            </p>
            {latest.seats_to_reserve !== inquiry.party_size && (
              <div className="event-warning-banner">
                Số ghế giữ chỗ ({latest.seats_to_reserve}) khác số khách dự kiến ({inquiry.party_size}).
              </div>
            )}
            <p><b>Điều khoản:</b> {latest.terms}</p>
            <small>
              Hết hạn: {new Date(latest.expires_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
              {latest.is_expired ? ' (Đã hết hạn)' : ''}
            </small>
          </section>
        )}

        {inquiry.allocations.length > 0 && (
          <div>
            <h4>Khung giờ giữ chỗ</h4>
            <div className="event-allocation-pills">
              {inquiry.allocations.map((a) => (
                <span key={a.id} className={`event-allocation-pill ${a.status === 'Released' ? 'released' : ''}`}>
                  {a.slot_time} · {a.seats_reserved} ghế ({a.status === 'Active' ? 'Đang giữ' : 'Đã nhả'})
                </span>
              ))}
            </div>
          </div>
        )}
    </>
  )
}

export function PartnerEventHistory({ activities }: { activities: EventInquiry['activities'] }) {
  return (
    <div>
      <h4>Lịch sử trao đổi & kiểm toán</h4>
      <ul className="event-timeline">
        {activities.map((a) => (
          <li key={a.id}>
            <strong>{eventActionLabel(a.action)}</strong> ({getActorRoleLabel(a.actor_role)})
            {a.message && <div>{a.message}</div>}
            <small>{new Date(a.created_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</small>
          </li>
        ))}
      </ul>
    </div>
  )
}
