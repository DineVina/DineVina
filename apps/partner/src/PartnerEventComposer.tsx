import { useState } from 'react'
import type { FormEvent } from 'react'
import {
  EVENT_TIME_OPTIONS, budgetRangeLabel, eventStatusLabel, eventStatusTone, formatVnd, historyStamp,
  latestProposal, proposalStatusLabel, proposalTotal, shortDate, todayInVietnam,
} from '@dinevina/shared'
import type { EventInquiry, EventPricingMode, EventProposalDraft } from '@dinevina/shared'

type Field = 'menu_summary' | 'area' | 'price_vnd' | 'terms' | 'valid_until' | 'event_date' | 'end_time' | 'seats_reserved'

function plusDays(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`)
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
}

export default function PartnerEventComposer({
  inquiry, venueCapacity, busy, error, onBack, onSubmit,
}: {
  inquiry: EventInquiry
  venueCapacity: number
  busy: boolean
  error: string
  onBack: () => void
  onSubmit: (draft: EventProposalDraft) => void
}) {
  const previous = latestProposal(inquiry)
  const version = (previous?.version ?? 0) + 1
  const today = todayInVietnam()
  const [menu, setMenu] = useState(previous?.menu_summary ?? '')
  const [area, setArea] = useState(previous?.area ?? '')
  const [mode, setMode] = useState<EventPricingMode>(previous?.pricing_mode ?? 'per_guest')
  const [price, setPrice] = useState(previous ? String(previous.price_vnd) : '')
  const [terms, setTerms] = useState(previous?.terms ?? '')
  const [eventDate, setEventDate] = useState(previous?.event_date ?? inquiry.preferred_date)
  const [start, setStart] = useState(previous?.start_time ?? inquiry.preferred_time)
  const [end, setEnd] = useState(previous?.end_time ?? EVENT_TIME_OPTIONS[Math.min(EVENT_TIME_OPTIONS.indexOf(inquiry.preferred_time) + 6, EVENT_TIME_OPTIONS.length - 1)])
  const [seats, setSeats] = useState(String(previous?.seats_reserved ?? inquiry.party_size))
  const [validUntil, setValidUntil] = useState(plusDays(today, 3) < inquiry.preferred_date ? plusDays(today, 3) : plusDays(today, 1))
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({})
  const [preview, setPreview] = useState(false)

  const priceValue = Number(price)
  const total = Number.isInteger(priceValue) && priceValue > 0 ? proposalTotal({ pricing_mode: mode, price_vnd: priceValue }, inquiry.party_size) : 0
  const revisionNote = previous?.status === 'revision_requested' ? previous.customer_note : undefined
  const revisionAt = inquiry.history.slice().reverse().find((entry) => entry.to_status === 'revision_requested')

  function draft(): EventProposalDraft {
    return {
      menu_summary: menu.trim(), area: area.trim(), pricing_mode: mode, price_vnd: priceValue, terms: terms.trim(),
      valid_until: validUntil, event_date: eventDate, start_time: start, end_time: end, seats_reserved: Number(seats),
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const next: Partial<Record<Field, string>> = {}
    if (!menu.trim()) next.menu_summary = 'Nhập thực đơn đề xuất.'
    if (!area.trim()) next.area = 'Nhập phòng / khu vực.'
    if (!Number.isInteger(priceValue) || priceValue <= 0) next.price_vnd = 'Giá phải là số nguyên dương (VND).'
    if (!terms.trim()) next.terms = 'Nhập điều khoản và hiệu lực.'
    if (!eventDate || eventDate <= today) next.event_date = 'Ngày tổ chức phải ở tương lai.'
    if (end <= start) next.end_time = 'Giờ kết thúc phải sau giờ bắt đầu.'
    const seatCount = Number(seats)
    if (!Number.isInteger(seatCount) || seatCount < 1 || seatCount > venueCapacity) next.seats_reserved = `Số chỗ giữ từ 1 đến ${venueCapacity}.`
    if (!validUntil || validUntil < today || validUntil > eventDate) next.valid_until = 'Hạn hiệu lực phải từ hôm nay đến trước ngày tổ chức.'
    setErrors(next)
    if (Object.keys(next).length === 0) onSubmit(draft())
  }

  const err = (field: Field) => errors[field] && <small className="event-field-error">{errors[field]}</small>

  return (
    <div className="event-composer">
      <aside className="event-composer-summary">
        <button type="button" className="event-link-button" onClick={onBack} disabled={busy}>← Quay lại yêu cầu</button>
        <p className="eyebrow">Yêu cầu {inquiry.inquiry_code}</p>
        <h3>{inquiry.occasion} {inquiry.party_size} khách</h3>
        <span className={`event-chip ${eventStatusTone(inquiry.status)}`}>{eventStatusLabel(inquiry.status, 'partner')}</span>
        <dl>
          <dt>Ngày mong muốn</dt><dd>{shortDate(inquiry.preferred_date)} · {inquiry.preferred_time}</dd>
          <dt>Số khách</dt><dd>{inquiry.party_size} người</dd>
          <dt>Ngân sách</dt><dd>{budgetRangeLabel(inquiry.budget_min_vnd, inquiry.budget_max_vnd)}</dd>
          <dt>Nhu cầu</dt><dd>{inquiry.special_needs || 'Không có'}</dd>
        </dl>
        {inquiry.proposals.length > 0 && (
          <div className="event-versions" aria-label="Phiên bản đề xuất">
            <p className="event-section-label">Phiên bản</p>
            {inquiry.proposals.map((item) => (
              <div key={item.version}><span>v{item.version} · {historyStamp(item.created_at)} · {formatVnd(item.price_vnd)}</span><span className="event-chip muted">{proposalStatusLabel(item.status)}</span></div>
            ))}
            <div><span>v{version} · Bản nháp hiện tại</span><span className="event-chip info">Đang soạn</span></div>
          </div>
        )}
      </aside>

      <form className="event-composer-form" onSubmit={submit} noValidate>
        <header><h3>Đề xuất tiệc</h3><span className="event-version-badge">Phiên bản v{version}</span></header>
        {revisionNote && (
          <div className="event-banner info" role="note">
            <b>Ghi chú chỉnh sửa từ khách{revisionAt ? ` (${historyStamp(revisionAt.created_at)})` : ''}</b>
            “{revisionNote}”
          </div>
        )}
        <label>Thực đơn đề xuất *
          <textarea value={menu} onChange={(e) => setMenu(e.target.value)} aria-invalid={Boolean(errors.menu_summary)} placeholder="Set 7 món: gỏi cuốn tôm thịt, súp cua, gà nướng mật ong…" />{err('menu_summary')}
        </label>
        <div className="event-form-row">
          <label>Phòng / khu vực *
            <input value={area} onChange={(e) => setArea(e.target.value)} aria-invalid={Boolean(errors.area)} placeholder="Phòng Sen · tối đa 36 khách" />{err('area')}
          </label>
          <label>Hình thức giá
            <select value={mode} onChange={(e) => setMode(e.target.value as EventPricingMode)}>
              <option value="per_guest">Theo đầu khách</option>
              <option value="package">Trọn gói</option>
            </select>
          </label>
          <label>{mode === 'per_guest' ? 'Giá mỗi khách (₫) *' : 'Giá trọn gói (₫) *'}
            <input type="number" min="1" step="1000" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} aria-invalid={Boolean(errors.price_vnd)} />
            {err('price_vnd') || <small>Tổng dự kiến: {total ? formatVnd(total) : '—'}</small>}
          </label>
        </div>
        <div className="event-form-row">
          <label>Ngày tổ chức *
            <input type="date" min={plusDays(today, 1)} value={eventDate} onChange={(e) => setEventDate(e.target.value)} aria-invalid={Boolean(errors.event_date)} />{err('event_date')}
          </label>
          <label>Giờ bắt đầu
            <select value={start} onChange={(e) => setStart(e.target.value)}>{EVENT_TIME_OPTIONS.map((slot) => <option key={slot}>{slot}</option>)}</select>
          </label>
          <label>Giờ kết thúc *
            <select value={end} onChange={(e) => setEnd(e.target.value)} aria-invalid={Boolean(errors.end_time)}>{EVENT_TIME_OPTIONS.map((slot) => <option key={slot}>{slot}</option>)}</select>{err('end_time')}
          </label>
        </div>
        <div className="event-form-row">
          <label>Số chỗ giữ *
            <input type="number" min="1" max={venueCapacity} value={seats} onChange={(e) => setSeats(e.target.value)} aria-invalid={Boolean(errors.seats_reserved)} />
            {err('seats_reserved') || <small>Khách đặt {inquiry.party_size} người · sức chứa {venueCapacity}</small>}
          </label>
          <label>Hiệu lực đến *
            <input type="date" min={today} max={eventDate} value={validUntil} onChange={(e) => setValidUntil(e.target.value)} aria-invalid={Boolean(errors.valid_until)} />{err('valid_until')}
          </label>
        </div>
        <label>Điều khoản & hiệu lực *
          <textarea value={terms} onChange={(e) => setTerms(e.target.value)} aria-invalid={Boolean(errors.terms)} placeholder="Đặt cọc 30% trong 48 giờ sau khi chấp nhận. Hủy trước 5 ngày hoàn 100% cọc." />{err('terms')}
        </label>
        <div className="event-banner info">Sau khi gửi, yêu cầu chuyển sang “Đã gửi đề xuất”. Mỗi lần gửi tạo một phiên bản mới có dấu thời gian để đối chiếu.</div>
        {preview && (
          <div className="event-preview" aria-label="Xem trước như khách">
            <p className="event-section-label">Khách sẽ thấy</p>
            <p><b>Đề xuất v{version} · {area || '—'}</b> — {total ? formatVnd(total) : '—'}</p>
            <p>{menu || '—'}</p>
            <p>{shortDate(eventDate)} · {start}–{end} · giữ {seats} chỗ · hiệu lực đến {shortDate(validUntil)}</p>
            <p>{terms || '—'}</p>
          </div>
        )}
        {error && <div className="event-banner error" role="alert">{error}</div>}
        <div className="event-detail-footer">
          <button type="button" className="event-link-button" onClick={onBack} disabled={busy}>Hủy soạn</button>
          <span className="spacer" />
          <button type="button" className="event-secondary-button" onClick={() => setPreview((value) => !value)}>{preview ? 'Ẩn xem trước' : 'Xem trước như khách'}</button>
          <button type="submit" className="primary-button small" disabled={busy}>{busy ? 'Đang gửi…' : `Gửi đề xuất${version > 1 ? ` v${version}` : ''}`}</button>
        </div>
      </form>
    </div>
  )
}
