import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import {
  EVENT_VENUE_CAPACITY_FALLBACK,
  MAX_PAGE_SIZE,
  EVENT_TIME_SLOTS,
  ReservationDialog,
  createEventInquiry,
  apiFetch,
  loadAvailability,
  mapSummaryToVenue,
  todayInVietnam,
  requestErrorMessage,
} from '@dinevina/shared'
import type { ApiVenueSummary, EventInquiry, Venue } from '@dinevina/shared'

export default function EventBookingModal({
  venuesList,
  defaultName = '',
  defaultPhone = '',
  onClose,
  onCreated,
}: {
  venuesList: Venue[]
  defaultName?: string
  defaultPhone?: string
  onClose: () => void
  onCreated: (inquiry: EventInquiry) => void
}) {
  const [options, setOptions] = useState(venuesList)
  const today = todayInVietnam()
  const [venueId, setVenueId] = useState(options[0] ? String(options[0].id) : '')
  const [customerName, setCustomerName] = useState(defaultName)
  const [customerPhone, setCustomerPhone] = useState(defaultPhone)
  const [occasion, setOccasion] = useState('Sinh nhật')
  const [preferredDate, setPreferredDate] = useState(() => {
    const d = new Date(`${today}T12:00:00+07:00`)
    d.setDate(d.getDate() + 3)
    return d.toISOString().slice(0, 10)
  })
  const [preferredTime, setPreferredTime] = useState('19:00')
  const [partySize, setPartySize] = useState('12')
  const [budgetMin, setBudgetMin] = useState('5000000')
  const [budgetMax, setBudgetMax] = useState('12000000')
  const [specialNeeds, setSpecialNeeds] = useState('')
  const [preferredCapacity, setPreferredCapacity] = useState<{ key: string; seats: number } | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [created, setCreated] = useState<EventInquiry | null>(null)
  const idempotencyKeyRef = useRef(`evt-ui-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`)

  useEffect(() => {
    const controller = new AbortController()
    async function loadVenues() {
      const venues: Venue[] = []
      let page = 1
      let total = 0
      do {
        const response = await apiFetch(`/api/venues?exclude_demo=true&page_size=${MAX_PAGE_SIZE}&page=${page}`, { signal: controller.signal })
        if (!response.ok) throw new Error('Không tải được danh sách nhà hàng.')
        const data = await response.json() as { items: ApiVenueSummary[]; total: number }
        venues.push(...data.items.map(mapSummaryToVenue))
        total = data.total
        if (data.items.length === 0) break
        page += 1
      } while (venues.length < total)
      if (!controller.signal.aborted) {
        setOptions(venues)
        setVenueId((id) => venues.some((venue) => String(venue.id) === id) ? id : String(venues[0]?.id ?? ''))
      }
    }
    void loadVenues().catch(() => { if (!controller.signal.aborted) setError('Không tải được danh sách nhà hàng.') })
    return () => controller.abort()
  }, [])

  const selectedVenue = options.find((v) => String(v.id) === venueId) ?? options[0]
  const maxCap = selectedVenue?.maxCapacity || EVENT_VENUE_CAPACITY_FALLBACK

  const capacityKey = `${venueId}/${preferredDate}/${preferredTime}`
  useEffect(() => {
    if (!venueId || !preferredDate) return
    const controller = new AbortController()
    void loadAvailability(venueId, preferredDate, 1, controller.signal).then((slots) => {
      const slot = slots.find((item) => item.time === preferredTime)
      const seats = slot?.status === 'Available' && !slot.is_blocked ? (slot.remaining_capacity ?? 0) : 0
      if (!controller.signal.aborted) setPreferredCapacity({ key: capacityKey, seats })
    }).catch(() => { if (!controller.signal.aborted) setPreferredCapacity(null) })
    return () => controller.abort()
  }, [venueId, preferredDate, preferredTime, capacityKey])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedVenue) return
    setError('')
    const guests = Number(partySize)
    const minVnd = Number(budgetMin)
    const maxVnd = Number(budgetMax)
    if (!customerName.trim() || customerPhone.trim().length < 8) {
      setError('Vui lòng nhập họ tên và số điện thoại liên hệ hợp lệ.')
      return
    }
    if (!Number.isInteger(guests) || guests < 1 || guests > maxCap) {
      setError(`Số khách phải từ 1 đến ${maxCap} (sức chứa tối đa của nhà hàng).`)
      return
    }
    if (!Number.isFinite(minVnd) || !Number.isFinite(maxVnd) || minVnd < 0 || minVnd > maxVnd) {
      setError('Ngân sách tối thiểu không được lớn hơn ngân sách tối đa.')
      return
    }

    setSubmitting(true)
    try {
      const inquiry = await createEventInquiry({
        venue_id: String(selectedVenue.id),
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
        occasion: occasion.trim(),
        preferred_date: preferredDate,
        preferred_time: preferredTime,
        party_size: guests,
        budget_min_vnd: Math.round(minVnd),
        budget_max_vnd: Math.round(maxVnd),
        special_needs: specialNeeds.trim(),
        idempotency_key: idempotencyKeyRef.current,
      })
      setCreated(inquiry)
      onCreated(inquiry)
    } catch (err) {
      setError(requestErrorMessage(err, 'Không thể gửi yêu cầu đặt tiệc.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <ReservationDialog label="Gửi yêu cầu đặt tiệc" className="feature-modal compact-modal" onClose={onClose}>
      {created ? (
        <div className="booking-success" role="status">
          <span>✓</span>
          <p className="eyebrow">Đã lưu yêu cầu · Mã {created.inquiry_code}</p>
          <h2>Đã gửi yêu cầu đặt tiệc!</h2>
          <p>
            Yêu cầu tại <b>{created.venue_name}</b> đã được lưu vào hệ thống. Bạn chưa giữ chỗ cho đến khi
            chấp nhận báo giá và đối tác xác nhận. Theo dõi tại <b>Lịch của tôi → Sự kiện</b>.
          </p>
          <button type="button" className="primary-button" onClick={onClose}>Hoàn tất</button>
        </div>
      ) : (
        <>
          <div className="feature-modal-header">
            <p className="eyebrow">Đặt tiệc & sự kiện</p>
            <h2>Cho chúng mình biết nhu cầu của bạn.</h2>
            <p>Gửi yêu cầu để nhà hàng báo giá thực đơn, khu vực và khung giờ giữ chỗ.</p>
          </div>
          {error && <div className="event-error-banner" role="alert">{error}</div>}
          <form className="feature-form" onSubmit={(e) => void handleSubmit(e)}>
            <div className="form-grid">
              <label>
                Nhà hàng
                <select value={venueId} onChange={(e) => setVenueId(e.target.value)} required>
                  {options.map((venue) => (
                    <option key={String(venue.id)} value={String(venue.id)}>
                      {venue.name} (tối đa {venue.maxCapacity || EVENT_VENUE_CAPACITY_FALLBACK} khách)
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Dịp tổ chức
                <select value={occasion} onChange={(e) => setOccasion(e.target.value)}>
                  <option value="Sinh nhật">Sinh nhật</option>
                  <option value="Tiệc gia đình">Tiệc gia đình</option>
                  <option value="Tiếp khách">Tiếp khách</option>
                  <option value="Họp mặt công ty">Họp mặt công ty</option>
                  <option value="Kỷ niệm">Kỷ niệm</option>
                </select>
              </label>
              <label>
                Họ tên liên hệ
                <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} required />
              </label>
              <label>
                Số điện thoại
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="0901234567"
                  required
                />
              </label>
              <label>
                Ngày tổ chức
                <input
                  type="date"
                  min={today}
                  value={preferredDate}
                  onChange={(e) => setPreferredDate(e.target.value)}
                  required
                />
              </label>
              <label>
                Giờ mong muốn
                <select value={preferredTime} onChange={(e) => setPreferredTime(e.target.value)}>
                  {EVENT_TIME_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>{slot}</option>
                  ))}
                </select>
              </label>
              <label>
                Số khách (tối đa {maxCap} cho cả nhà hàng)
                <input
                  type="number"
                  min={1}
                  max={maxCap}
                  value={partySize}
                  onChange={(e) => setPartySize(e.target.value)}
                  required
                />
              </label>
              <label>
                Ngân sách tối thiểu (VND)
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={budgetMin}
                  onChange={(e) => setBudgetMin(e.target.value)}
                  required
                />
              </label>
              <label>
                Ngân sách tối đa (VND)
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={budgetMax}
                  onChange={(e) => setBudgetMax(e.target.value)}
                  required
                />
              </label>
            </div>
            {preferredCapacity?.key === capacityKey && (
                <p role="status">Khung giờ mong muốn hiện còn {preferredCapacity.seats} ghế. Bạn vẫn có thể gửi yêu cầu để thỏa thuận thời gian và số ghế với nhà hàng.</p>
            )}
            <label>
              Yêu cầu đặc biệt
              <textarea
                value={specialNeeds}
                onChange={(e) => setSpecialNeeds(e.target.value)}
                placeholder="Không gian riêng, trang trí, máy chiếu, thực đơn chay..."
              />
            </label>
            <button className="primary-button full" type="submit" disabled={submitting || !selectedVenue}>
              {submitting ? 'Đang gửi...' : 'Gửi yêu cầu đặt tiệc'}
            </button>
          </form>
        </>
      )}
    </ReservationDialog>
  )
}
