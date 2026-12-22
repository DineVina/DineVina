import { useEffect, useState } from 'react'
import {
  EventApiError,
  EVENT_END_TIME_SLOTS,
  EVENT_TIME_SLOTS,
  eventActionLabel,
  getActorRoleLabel,
  eventStatusLabel,
  eventStatusTone,
  formatBookingDate,
  formatVnd,
  partnerEventAction,
} from '@dinevina/shared'
import type { EventInquiry } from '@dinevina/shared'
import { useProposalCapacity } from './useProposalCapacity'

function defaultExpiryLocal(): string {
  const d = new Date(Date.now() + 2 * 86400_000)
  const tzOffset = d.getTimezoneOffset() * 60_000
  return new Date(d.getTime() - tzOffset).toISOString().slice(0, 16)
}

export default function PartnerEventDetail({
  inquiry,
  onUpdated,
  onReload,
}: {
  inquiry: EventInquiry
  onUpdated: (next: EventInquiry, notice: string) => void
  onReload: () => Promise<void>
}) {
  const latest = inquiry.proposals[inquiry.proposals.length - 1] ?? null
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [menuSummary, setMenuSummary] = useState(latest?.menu_summary ?? '')
  const [area, setArea] = useState(latest?.area ?? 'Phòng VIP')
  const [priceVnd, setPriceVnd] = useState(String(latest?.price_vnd ?? Math.max(inquiry.budget_min_vnd, 5000000)))
  const [terms, setTerms] = useState(latest?.terms ?? 'Đặt cọc ngoài hệ thống sau khi xác nhận, giữ chỗ 30 phút.')
  const [eventDate, setEventDate] = useState(latest?.event_date ?? inquiry.preferred_date)
  const [startTime, setStartTime] = useState(latest?.start_time ?? inquiry.preferred_time ?? '18:00')
  const [endTime, setEndTime] = useState(latest?.end_time ?? '20:00')
  const [seatsToReserve, setSeatsToReserve] = useState(String(latest?.seats_to_reserve ?? inquiry.party_size))
  const [expiresAt, setExpiresAt] = useState(defaultExpiryLocal)

  useEffect(() => {
    const p = inquiry.proposals[inquiry.proposals.length - 1] ?? null
    setMenuSummary(p?.menu_summary ?? '')
    setArea(p?.area ?? 'Phòng VIP')
    setPriceVnd(String(p?.price_vnd ?? Math.max(inquiry.budget_min_vnd, 5000000)))
    setTerms(p?.terms ?? 'Thống nhất thực đơn và điều khoản trực tiếp với nhà hàng.')
    setEventDate(p?.event_date ?? inquiry.preferred_date)
    setStartTime(p?.start_time ?? inquiry.preferred_time ?? '18:00')
    setEndTime(p?.end_time ?? '20:00')
    setSeatsToReserve(String(p?.seats_to_reserve ?? inquiry.party_size))
    setExpiresAt(defaultExpiryLocal())
    setNote('')
    setError('')
  }, [inquiry.id, inquiry.proposals, inquiry.budget_min_vnd, inquiry.preferred_date, inquiry.preferred_time, inquiry.party_size])

  const canReview = ['New', 'Submitted', 'Revision requested'].includes(inquiry.status)
  const canMutate = ['New', 'Submitted', 'In discussion', 'Under review', 'Clarification requested', 'Revision requested'].includes(inquiry.status)
  const canPropose =
    ['New', 'Submitted', 'In discussion', 'Under review', 'Revision requested'].includes(inquiry.status) ||
    (inquiry.status === 'Proposal sent' && Boolean(latest?.is_expired))

  const { capacity, capacityMessage, checking, refresh } = useProposalCapacity(
    inquiry.venue_id, eventDate, startTime, endTime, canPropose,
  )

  async function call(
    action: Parameters<typeof partnerEventAction>[1],
    body: Record<string, unknown>,
    notice: string,
  ) {
    setBusy(true)
    setError('')
    try {
      const updated = await partnerEventAction(inquiry.id, action, {
        ...body,
        expected_version: inquiry.version,
      })
      setNote('')
      onUpdated(updated, notice)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Thao tác không thành công.')
      if (err instanceof EventApiError && err.code === 'CAPACITY_CONFLICT' && action === 'proposals') {
        refresh()
      } else {
        await onReload()
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className="event-detail-card">
      <div className="record-title">
        <div>
          <h3>{inquiry.occasion} · {inquiry.customer_name}</h3>
          <small>
            Mã {inquiry.inquiry_code} · {inquiry.venue_name} · v{inquiry.version}
          </small>
        </div>
        <span className={`staff-badge ${eventStatusTone(inquiry.status)}`}>
          {eventStatusLabel(inquiry.status)}
        </span>
      </div>

      {error && <div className="event-error-banner" role="alert">{error}</div>}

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
          <h4>Slot giữ chỗ F7</h4>
          <div className="event-allocation-pills">
            {inquiry.allocations.map((a) => (
              <span key={a.id} className={`event-allocation-pill ${a.status === 'Released' ? 'released' : ''}`}>
                {a.slot_time} · {a.seats_reserved} ghế ({a.status === 'Active' ? 'Đang giữ' : 'Đã nhả'})
              </span>
            ))}
          </div>
        </div>
      )}

      {inquiry.status === 'Proposal accepted' && latest && (
        <div className="event-form-box">
          <p>
            Khách đã chấp nhận báo giá <b>v{latest.version}</b>. Bấm xác nhận để kiểm tra sức chứa F7 và khóa{' '}
            <b>{latest.seats_to_reserve} ghế</b> cho khung <b>{latest.start_time}–{latest.end_time}</b> ngày{' '}
            <b>{formatBookingDate(latest.event_date)}</b>.
          </p>
          <div className="event-action-bar">
            <button
              type="button"
              className="primary-button small"
              disabled={busy}
              onClick={() => void call('confirm', { proposal_id: latest.id }, 'Đã xác nhận tiệc và giữ chỗ F7.')}
            >
              Xác nhận tiệc & giữ chỗ
            </button>
          </div>
        </div>
      )}

      {canMutate && (
        <div className="event-form-box">
          <label>
            Ghi chú làm rõ hoặc lý do đóng yêu cầu
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Nhập câu hỏi làm rõ hoặc lý do không thể nhận tiệc..."
            />
          </label>
          <div className="event-action-bar">
            {canReview && (
              <button
                type="button"
                className="outline-button"
                disabled={busy}
                onClick={() => void call('review', { reason: note.trim() }, 'Đã chuyển sang đang xem xét.')}
              >
                Bắt đầu xem xét
              </button>
            )}
            <button
              type="button"
              className="outline-button"
              disabled={busy || !note.trim()}
              onClick={() => void call('clarify', { message: note.trim() }, 'Đã gửi yêu cầu làm rõ cho khách.')}
            >
              Yêu cầu làm rõ
            </button>
            <button
              type="button"
              className="outline-button"
              disabled={busy || !note.trim()}
              onClick={() => void call('close', { message: note.trim() }, 'Đã đóng yêu cầu.')}
            >
              Đóng yêu cầu
            </button>
          </div>
        </div>
      )}

      {canPropose && (
        <form
          className="event-form-box"
          onSubmit={(e) => {
            e.preventDefault()
            const parsedPrice = Number(priceVnd)
            const parsedSeats = Number(seatsToReserve)
            const expIso = new Date(expiresAt).toISOString()
            void call(
              'proposals',
              {
                menu_summary: menuSummary.trim(),
                area: area.trim(),
                price_vnd: Math.round(parsedPrice),
                terms: terms.trim(),
                event_date: eventDate,
                start_time: startTime,
                end_time: endTime,
                seats_to_reserve: parsedSeats,
                expires_at: expIso,
              },
              `Đã gửi đề xuất v${(latest?.version ?? 0) + 1} cho khách.`,
            )
          }}
        >
          <h4>Soạn báo giá {latest ? `v${latest.version + 1}` : 'v1'}</h4>
          <div className="form-grid">
            <label>
              Khu vực / phòng
              <input value={area} onChange={(e) => setArea(e.target.value)} required />
            </label>
            <label>
              Tổng giá (VND, &gt; 0)
              <input type="number" min={1} step={1} value={priceVnd} onChange={(e) => setPriceVnd(e.target.value)} required />
            </label>
            <label>
              Ngày tổ chức
              <input type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} required />
            </label>
            <label>
              Số ghế giữ chỗ{capacity !== null ? ` (tối đa ${capacity})` : ''}
              <input
                type="number"
                min={1}
                max={capacity ?? inquiry.venue_max_capacity}
                value={seatsToReserve}
                onChange={(e) => setSeatsToReserve(e.target.value)}
                required
              />
            </label>
            <label>
              Giờ bắt đầu
              <select value={startTime} onChange={(e) => setStartTime(e.target.value)}>
                {EVENT_TIME_SLOTS.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <label>
              Giờ kết thúc
              <select value={endTime} onChange={(e) => setEndTime(e.target.value)}>
                {EVENT_END_TIME_SLOTS.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <label>
              Hiệu lực đến
              <input type="datetime-local" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} required />
            </label>
          </div>
          <p role="status">{capacityMessage}</p>
          <label>
            Tóm tắt gói / thực đơn
            <textarea value={menuSummary} onChange={(e) => setMenuSummary(e.target.value)} required placeholder="VD: Set tiệc 6 món + đồ uống không cồn..." />
          </label>
          <label>
            Điều khoản áp dụng
            <textarea value={terms} onChange={(e) => setTerms(e.target.value)} required />
          </label>
          <button type="submit" className="primary-button small" disabled={busy || checking || capacity === 0 || (capacity !== null && Number(seatsToReserve) > capacity)}>
            Gửi báo giá cho khách
          </button>
        </form>
      )}

      {inquiry.status === 'Event confirmed' && (
        <div className="event-form-box">
          <h4>Hủy tiệc sau xác nhận</h4>
          {inquiry.cancellation_pending && (
            <div className="event-warning-banner">
              Yêu cầu hủy bởi <b>{inquiry.cancellation_requested_role}</b>: {inquiry.cancellation_reason}
            </div>
          )}
          <label>
            {inquiry.cancellation_pending ? 'Lý do duyệt hoặc từ chối hủy' : 'Lý do gửi yêu cầu hủy tiệc'}
            <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Nhập lý do..." />
          </label>
          <div className="event-action-bar">
            {inquiry.cancellation_pending ? (
              <>
                <button
                  type="button"
                  className="primary-button small"
                  disabled={busy || !note.trim()}
                  onClick={() => void call('cancellation-requests/decide', { decision: 'approve', reason: note.trim() }, 'Đã duyệt hủy tiệc và nhả chỗ F7.')}
                >
                  Duyệt hủy & nhả chỗ
                </button>
                <button
                  type="button"
                  className="outline-button"
                  disabled={busy || !note.trim()}
                  onClick={() => void call('cancellation-requests/decide', { decision: 'reject', reason: note.trim() }, 'Đã từ chối hủy tiệc, giữ nguyên chỗ.')}
                >
                  Từ chối hủy
                </button>
              </>
            ) : (
              <button
                type="button"
                className="outline-button"
                disabled={busy || !note.trim()}
                onClick={() => void call('cancellation-requests', { reason: note.trim() }, 'Đã ghi nhận yêu cầu hủy tiệc.')}
              >
                Gửi yêu cầu hủy
              </button>
            )}
          </div>
        </div>
      )}

      <div>
        <h4>Lịch sử trao đổi & kiểm toán</h4>
        <ul className="event-timeline">
          {inquiry.activities.map((a) => (
            <li key={a.id}>
              <strong>{eventActionLabel(a.action)}</strong> ({getActorRoleLabel(a.actor_role)})
              {a.message && <div>{a.message}</div>}
              <small>{new Date(a.created_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</small>
            </li>
          ))}
        </ul>
      </div>
    </article>
  )
}
