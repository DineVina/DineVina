import { useState } from 'react'
import type { FormEvent } from 'react'
import { ReservationDialog, todayInVietnam } from '@dinevina/shared'
import type { EventRequest, Venue } from '@dinevina/shared'

export default function EventBookingModal({
  venuesList,
  onClose,
  onSubmit,
}: {
  venuesList: Venue[]
  onClose: () => void
  onSubmit: (event: Omit<EventRequest, 'id' | 'status' | 'messages'>) => void
}) {
  const [submitted, setSubmitted] = useState(false)
  const today = todayInVietnam()
  const eventVenues = venuesList.filter(
    (v) => v.amenities.some((a) => a.includes('Phòng riêng') || a.includes('máy chiếu')) || (v.maxCapacity || 0) >= 80,
  )
  const options = eventVenues.length > 0 ? eventVenues : venuesList

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (options.length === 0) return
    const form = new FormData(event.currentTarget)
    const contactMethod = String(form.get('contactMethod') || '').trim()
    const rawNeeds = String(form.get('needs') || '').trim()
    const combinedNeeds = contactMethod
      ? rawNeeds ? `${rawNeeds} (Liên hệ: ${contactMethod})` : `Liên hệ ưu tiên: ${contactMethod}`
      : rawNeeds
    onSubmit({
      venueName: String(form.get('venueName') || options[0].name),
      occasion: String(form.get('occasion')),
      date: String(form.get('date')),
      guests: String(form.get('guests')),
      budget: String(form.get('budget')),
      needs: combinedNeeds,
    })
    setSubmitted(true)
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
                <select name="venueName">
                  {options.map((venue) => <option key={venue.id}>{venue.name}</option>)}
                </select>
              </label>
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
            <button className="primary-button full" type="submit" disabled={options.length === 0}>
              Gửi yêu cầu đặt tiệc
            </button>
          </form>
        </>
      )}
    </ReservationDialog>
  )
}
