import { useState } from 'react'
import type { FormEvent } from 'react'
import { ReservationDialog, localizeOccasion } from '@dinevina/shared'
import type { EventRequest, Venue } from '@dinevina/shared'
import { useT } from './i18n'

const EVENT_OCCASIONS = ['Sinh nhật', 'Tiệc gia đình', 'Tiếp khách', 'Họp mặt công ty']
const EVENT_BUDGETS = [
  { value: '5–10 triệu', en: '5–10M VND' },
  { value: '10–20 triệu', en: '10–20M VND' },
  { value: '20–40 triệu', en: '20–40M VND' },
  { value: 'Trên 40 triệu', en: 'Over 40M VND' },
]

export default function EventBookingModal({
  venuesList,
  onClose,
  onSubmit,
}: {
  venuesList: Venue[]
  onClose: () => void
  onSubmit: (event: Omit<EventRequest, 'id' | 'status' | 'messages'>) => void
}) {
  const { locale, t } = useT()
  const [submitted, setSubmitted] = useState(false)
  const eventVenues = venuesList.filter(
    (v) => v.amenities.some((a) => {
      const low = a.toLocaleLowerCase('vi-VN')
      return low.includes('phòng riêng') || low.includes('private room') || low.includes('máy chiếu') || low.includes('projector')
    }) || (v.maxCapacity || 0) >= 80,
  )
  const options = eventVenues.length > 0 ? eventVenues : venuesList

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    onSubmit({
      venueName: String(form.get('venueName')),
      occasion: String(form.get('occasion')),
      date: String(form.get('date')),
      guests: String(form.get('guests')),
      budget: String(form.get('budget')),
      needs: String(form.get('needs') || ''),
    })
    setSubmitted(true)
  }

  return (
    <ReservationDialog label={t('event.dialogLabel')} className="feature-modal compact-modal" onClose={onClose}>
      {submitted ? (
        <div className="booking-success" role="status">
          <span aria-hidden="true">✓</span>
          <p className="eyebrow">{t('event.sentEyebrow')}</p>
          <h2>{t('event.sentTitle')}</h2>
          <p>{t('event.sentBody')} <b>{locale === 'en' ? 'My Schedule' : 'Lịch của tôi'}</b>.</p>
          <button type="button" className="primary-button" onClick={onClose}>{t('event.done')}</button>
        </div>
      ) : (
        <>
          <div className="feature-modal-header">
            <p className="eyebrow">{t('event.eyebrow')}</p>
            <h2>{t('event.title')}</h2>
            <p>{t('event.subtitle')}</p>
          </div>
          <form className="feature-form" onSubmit={submit}>
            <div className="form-grid">
              <label>
                {t('event.venue')}
                <select name="venueName">
                  {options.map((venue) => <option key={venue.id}>{venue.name}</option>)}
                </select>
              </label>
              <label>
                {t('event.occasion')}
                <select name="occasion">
                  {EVENT_OCCASIONS.map((item) => (
                    <option key={item} value={item}>{localizeOccasion(item, locale)}</option>
                  ))}
                </select>
              </label>
              <label>
                {t('event.date')}
                <input name="date" type="date" required defaultValue="2026-11-24" />
              </label>
              <label>
                {t('event.guests')}
                <input name="guests" type="number" min="6" defaultValue="20" required />
              </label>
              <label>
                {t('event.budget')}
                <select name="budget">
                  {EVENT_BUDGETS.map((item) => (
                    <option key={item.value} value={item.value}>{locale === 'en' ? item.en : item.value}</option>
                  ))}
                </select>
              </label>
              <label>
                {t('event.contact')}
                <select>
                  <option value="email">Email</option>
                  <option value="phone">{locale === 'en' ? 'Phone' : 'Điện thoại'}</option>
                </select>
              </label>
            </div>
            <label>
              {t('event.needs')}
              <textarea name="needs" placeholder={t('event.needsPlaceholder')} />
            </label>
            <button className="primary-button full" type="submit">{t('event.submit')}</button>
          </form>
        </>
      )}
    </ReservationDialog>
  )
}
