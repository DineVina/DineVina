import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { apiFetch, eventRequest, mapSummaryToVenue, ReservationDialog, todayInVietnam } from '@dinevina/shared'
import type { ApiVenueSummary, Venue } from '@dinevina/shared'

export default function EventBookingModal({
  venuesList,
  onClose,
  onSubmit,
}: {
  venuesList: Venue[]
  onClose: () => void
  onSubmit: () => void
}) {
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [allVenues, setAllVenues] = useState(venuesList)
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      const venues: Venue[] = []
      let page = 1
      let total = 0
      do {
        const response = await apiFetch(`/api/venues?exclude_demo=true&page_size=50&page=${page}`, { signal: controller.signal })
        if (!response.ok) throw new Error('Không tải được danh sách nhà hàng.')
        const data = await response.json() as { items: ApiVenueSummary[]; total: number }
        venues.push(...data.items.map(mapSummaryToVenue))
        total = data.total
        if (data.items.length === 0) break
        page += 1
      } while (venues.length < total)
      if (!controller.signal.aborted) setAllVenues(venues)
    }
    void load().catch(() => { if (!controller.signal.aborted) setError('Không tải được danh sách nhà hàng.') })
    return () => controller.abort()
  }, [])
  const today = todayInVietnam()
  const eventVenues = allVenues.filter(
    (v) => v.amenities.some((a) => a.includes('Phòng riêng') || a.includes('máy chiếu')) || (v.maxCapacity || 0) >= 80,
  )
  const options = eventVenues.length > 0 ? eventVenues : allVenues

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (options.length === 0) return
    const form = new FormData(event.currentTarget)
    const contactMethod = String(form.get('contactMethod') || '').trim()
    const rawNeeds = String(form.get('needs') || '').trim()
    const combinedNeeds = contactMethod
      ? rawNeeds ? `${rawNeeds} (Liên hệ: ${contactMethod})` : `Liên hệ ưu tiên: ${contactMethod}`
      : rawNeeds
    const budget = String(form.get('budget'))
    const budgets: Record<string, [number, number]> = { '5–10 triệu': [5000000, 10000000], '10–20 triệu': [10000000, 20000000], '20–40 triệu': [20000000, 40000000], 'Trên 40 triệu': [40000000, 1000000000] }
    const [min, max] = budgets[budget]
    setSaving(true)
    setError('')
    try {
      await eventRequest('/event-inquiries', {
        venue_id: String(form.get('venueId')), customer_name: String(form.get('customerName')),
        customer_phone: String(form.get('customerPhone')), occasion: String(form.get('occasion')),
        preferred_date: String(form.get('date')), preferred_time: String(form.get('time')), party_size: Number(form.get('guests')),
        budget_min_vnd: min, budget_max_vnd: max, special_needs: combinedNeeds,
      })
      onSubmit()
      setSubmitted(true)
    } catch (err) { setError(err instanceof Error ? err.message : 'Không gửi được yêu cầu.') }
    finally { setSaving(false) }
  }

  return (
    <ReservationDialog label="Gửi yêu cầu đặt tiệc" className="feature-modal compact-modal" onClose={onClose}>
      {submitted ? (
        <div className="booking-success" role="status">
          <span>✓</span>
          <p className="eyebrow">Yêu cầu tiệc đã được gửi</p>
          <h2>Đối tác sẽ phản hồi bằng đề xuất</h2>
          <p>Bạn có thể theo dõi trao đổi và chấp nhận đề xuất trong mục <b>Lịch của tôi</b>.</p>
          <button type="button" className="primary-button" onClick={onClose}>Hoàn tất</button>
        </div>
      ) : (
        <>
          <div className="feature-modal-header">
            <p className="eyebrow">Đặt tiệc & sự kiện</p>
            <h2>Cho chúng mình biết nhu cầu của bạn.</h2>
            <p>Nhà hàng sẽ gửi gói thực đơn, mức giá và điều kiện để bạn duyệt.</p>
          </div>
          <form className="feature-form" onSubmit={submit}>
            <div className="form-grid">
              <label>
                Nhà hàng
                <select name="venueId">
                  {options.map((venue) => <option key={venue.id} value={venue.id}>{venue.name}</option>)}
                </select>
              </label>
              <label>Họ tên<input name="customerName" required maxLength={120} /></label>
              <label>Số điện thoại<input name="customerPhone" required maxLength={32} /></label>
              <label>
                Dịp tổ chức
                <select name="occasion">
                  <option>Sinh nhật</option>
                  <option>Tiệc gia đình</option>
                  <option>Tiếp khách</option>
                  <option>Họp mặt công ty</option>
                </select>
              </label>
              <label>
                Ngày tổ chức
                <input name="date" type="date" required min={today} defaultValue={today} />
              </label>
              <label>
                Số khách
                <input name="guests" type="number" min="6" defaultValue="20" required />
              </label>
              <label>Giờ tổ chức<input name="time" type="time" step="1800" required defaultValue="19:00" /></label>
              <label>
                Ngân sách
                <select name="budget">
                  <option>5–10 triệu</option>
                  <option>10–20 triệu</option>
                  <option>20–40 triệu</option>
                  <option>Trên 40 triệu</option>
                </select>
              </label>
              <label>
                Liên hệ ưu tiên
                <select name="contactMethod">
                  <option>Email</option>
                  <option>Điện thoại</option>
                </select>
              </label>
            </div>
            <label>
              Yêu cầu đặc biệt
              <textarea name="needs" placeholder="Không gian riêng, trang trí, máy chiếu, thực đơn chay..." />
            </label>
            {error && <p role="alert">{error}</p>}
            <button className="primary-button full" type="submit" disabled={saving || options.length === 0}>
              Gửi yêu cầu đặt tiệc
            </button>
          </form>
        </>
      )}
    </ReservationDialog>
  )
}
