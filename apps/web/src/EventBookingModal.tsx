import { useState } from 'react'
import type { FormEvent } from 'react'
import {
  EVENT_TIME_OPTIONS, ReservationDialog, budgetRangeLabel, createEventInquiry, eventIdempotencyKey,
  eventInquiryErrorMessage, eventStatusLabel, shortDate, todayInVietnam,
} from '@dinevina/shared'
import type { EventCustomer, EventInquiry, EventInquiryCreate, Venue } from '@dinevina/shared'

const BUDGETS: Array<{ label: string; min: number; max: number }> = [
  { label: '5–10 triệu', min: 5_000_000, max: 10_000_000 },
  { label: '10–20 triệu', min: 10_000_000, max: 20_000_000 },
  { label: '20–40 triệu', min: 20_000_000, max: 40_000_000 },
  { label: 'Trên 40 triệu', min: 40_000_000, max: 0 },
]
const OCCASIONS = ['Sinh nhật', 'Tiệc gia đình', 'Tiếp khách', 'Họp mặt công ty', 'Họp lớp', 'Kỷ niệm']
const PHONE_PATTERN = /^(0|\+84)(3|5|7|8|9)\d{8}$/

type Errors = Partial<Record<'date' | 'guests' | 'phone', string>>

function addDays(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`)
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
}

export default function EventBookingModal({
  venuesList,
  customer,
  onClose,
  onSubmitted,
  onTrack,
}: {
  venuesList: Venue[]
  customer: EventCustomer
  onClose: () => void
  onSubmitted: (inquiry: EventInquiry) => void
  onTrack: () => void
}) {
  const eventVenues = venuesList.filter(
    (v) => v.amenities.some((a) => a.includes('Phòng riêng') || a.includes('máy chiếu')) || (v.maxCapacity || 0) >= 80,
  )
  const options = eventVenues.length > 0 ? eventVenues : venuesList
  const minDate = addDays(todayInVietnam(), 1)
  const [venueId, setVenueId] = useState(options[0] ? String(options[0].id) : '')
  const [occasion, setOccasion] = useState(OCCASIONS[0])
  const [date, setDate] = useState(addDays(todayInVietnam(), 21))
  const [time, setTime] = useState('18:00')
  const [guests, setGuests] = useState('20')
  const [budget, setBudget] = useState(BUDGETS[0].label)
  const [contact, setContact] = useState<'email' | 'phone'>('email')
  const [phone, setPhone] = useState('')
  const [needs, setNeeds] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [submitError, setSubmitError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [idempotencyKey] = useState(eventIdempotencyKey)
  const [created, setCreated] = useState<EventInquiry | null>(null)

  const venue = options.find((item) => String(item.id) === venueId)
  const capacity = venue?.maxCapacity || 0

  function validate(): Errors {
    const next: Errors = {}
    const count = Number(guests)
    if (!date || date < minDate) next.date = 'Ngày tổ chức phải từ ngày mai trở đi.'
    if (!Number.isInteger(count) || count <= 0) next.guests = 'Số khách phải là số nguyên lớn hơn 0.'
    else if (capacity && count > capacity) next.guests = `Nhà hàng này nhận tối đa ${capacity} khách.`
    if (contact === 'phone' && !PHONE_PATTERN.test(phone.replace(/\s/g, ''))) next.phone = 'Số điện thoại Việt Nam chưa hợp lệ.'
    return next
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const found = validate()
    setErrors(found)
    if (Object.keys(found).length > 0 || !venue || submitting) return
    const range = BUDGETS.find((item) => item.label === budget) ?? BUDGETS[0]
    const payload: EventInquiryCreate = {
      venue_id: String(venue.id), venue_name: venue.name, occasion, preferred_date: date, preferred_time: time,
      party_size: Number(guests), budget_min_vnd: range.min, budget_max_vnd: range.max, special_needs: needs.trim(),
      contact_preference: contact, customer_name: customer.name, customer_phone: phone.replace(/\s/g, ''), customer_email: '',
    }
    setSubmitting(true)
    setSubmitError('')
    try {
      const inquiry = await createEventInquiry(customer, payload, idempotencyKey)
      setCreated(inquiry)
      onSubmitted(inquiry)
    } catch (error) {
      setSubmitError(eventInquiryErrorMessage(error))
    } finally {
      setSubmitting(false)
    }
  }

  if (created) {
    return (
      <ReservationDialog label="Đã gửi yêu cầu đặt tiệc" className="feature-modal compact-modal" onClose={onClose}>
        <div className="event-success" role="status">
          <p className="eyebrow">Đặt tiệc & sự kiện</p>
          <h2>Đã gửi yêu cầu đặt tiệc!</h2>
          <span className="event-success-icon" aria-hidden="true">✓</span>
          <p>{created.venue_name} sẽ gửi đề xuất thực đơn, báo giá và điều kiện đặt cọc trong vòng 24 giờ. Bạn sẽ nhận thông báo khi có đề xuất.</p>
          <div className="event-success-summary">
            <span className="event-chip warn">{eventStatusLabel(created.status, 'customer')}</span>
            <b>{created.occasion} · {created.venue_name}</b>
            <span>
              Mã {created.inquiry_code} · {shortDate(created.preferred_date)} · {created.party_size} khách ·{' '}
              {budgetRangeLabel(created.budget_min_vnd, created.budget_max_vnd)} · Liên hệ qua {created.contact_preference === 'email' ? 'email' : 'điện thoại'}
            </span>
          </div>
          <div className="event-success-actions">
            <button type="button" className="primary-button" onClick={onTrack}>Xem yêu cầu của tôi</button>
            <button type="button" className="event-secondary-button" onClick={onClose}>Về trang chủ</button>
          </div>
        </div>
      </ReservationDialog>
    )
  }

  return (
    <ReservationDialog label="Gửi yêu cầu đặt tiệc" className="feature-modal compact-modal" busy={submitting} onClose={onClose}>
      <div className="feature-modal-header">
        <p className="eyebrow">Đặt tiệc & sự kiện</p>
        <h2>Cho chúng mình biết nhu cầu của bạn.</h2>
        <p>Nhà hàng sẽ gửi gói thực đơn, mức giá và điều kiện để bạn duyệt.</p>
      </div>
      <form className="feature-form" onSubmit={submit} noValidate>
        <label>
          Nhà hàng
          <select value={venueId} onChange={(e) => setVenueId(e.target.value)} required>
            {options.map((item) => <option key={item.id} value={String(item.id)}>{item.name}</option>)}
          </select>
          <small className="event-hint">Danh sách gồm các nhà hàng nhận đặt tiệc{capacity ? ` · tối đa ${capacity} khách` : ''}.</small>
        </label>
        <div className="form-grid">
          <label>
            Dịp tổ chức
            <select value={occasion} onChange={(e) => setOccasion(e.target.value)}>
              {OCCASIONS.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <label>
            Ngày tổ chức
            <input type="date" min={minDate} value={date} onChange={(e) => setDate(e.target.value)} aria-invalid={Boolean(errors.date)} aria-describedby="event-date-error" required />
            {errors.date && <span id="event-date-error" className="event-field-error">{errors.date}</span>}
          </label>
          <label>
            Giờ bắt đầu mong muốn
            <select value={time} onChange={(e) => setTime(e.target.value)}>
              {EVENT_TIME_OPTIONS.map((slot) => <option key={slot}>{slot}</option>)}
            </select>
          </label>
          <label>
            Số khách
            <input type="number" min="1" max={capacity || undefined} inputMode="numeric" value={guests} onChange={(e) => setGuests(e.target.value)} aria-invalid={Boolean(errors.guests)} aria-describedby="event-guests-error" required />
            {errors.guests && <span id="event-guests-error" className="event-field-error">{errors.guests}</span>}
          </label>
          <label>
            Ngân sách
            <select value={budget} onChange={(e) => setBudget(e.target.value)}>
              {BUDGETS.map((item) => <option key={item.label}>{item.label}</option>)}
            </select>
          </label>
          <label>
            Liên hệ ưu tiên
            <select value={contact} onChange={(e) => setContact(e.target.value as 'email' | 'phone')}>
              <option value="email">Email</option>
              <option value="phone">Điện thoại</option>
            </select>
          </label>
        </div>
        {contact === 'phone' && (
          <label>
            Số điện thoại liên hệ
            <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="09xx xxx xxx" aria-invalid={Boolean(errors.phone)} aria-describedby="event-phone-error" />
            {errors.phone && <span id="event-phone-error" className="event-field-error">{errors.phone}</span>}
          </label>
        )}
        <label>
          Yêu cầu đặc biệt
          <textarea value={needs} onChange={(e) => setNeeds(e.target.value)} maxLength={1000} placeholder="Không gian riêng, trang trí, máy chiếu, thực đơn chay..." />
        </label>
        {submitError && <div className="event-banner error" role="alert">{submitError}</div>}
        <button className="primary-button full" type="submit" disabled={submitting || !venue}>
          {submitting ? 'Đang gửi…' : 'Gửi yêu cầu đặt tiệc'}
        </button>
      </form>
    </ReservationDialog>
  )
}
