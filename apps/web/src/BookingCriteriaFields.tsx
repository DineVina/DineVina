import { useId, useRef, useState } from 'react'
import { bookingDateLabel } from '@dinevina/shared'

const weekdays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
function monthStart(date: string) {
  return new Date(date.slice(0, 7) + '-01T00:00:00Z')
}

function shiftMonth(month: Date, offset: number) {
  const next = new Date(month)
  next.setUTCMonth(next.getUTCMonth() + offset)
  return next
}

function DateChoices({ selected, today, onSelect, id }: {
  selected: string
  today: string
  id: string
  onSelect: (date: string) => void
}) {
  const [month, setMonth] = useState(() => monthStart(selected))
  const year = month.getUTCFullYear()
  const monthNumber = month.getUTCMonth() + 1
  const monthText = `Tháng ${monthNumber}, ${year}`
  const daysInMonth = new Date(shiftMonth(month, 1).getTime() - 1).getUTCDate()
  const firstColumn = (month.getUTCDay() + 6) % 7
  const prefix = month.toISOString().slice(0, 7)

  return (
    <section id={id} className="booking-picker" aria-label="Lịch chọn ngày">
      <div className="booking-picker-navigation">
        <button type="button" className="booking-icon-button" aria-label="Tháng trước" disabled={month <= monthStart(today)} onClick={() => setMonth(shiftMonth(month, -1))}>‹</button>
        <b aria-live="polite">{monthText}</b>
        <button type="button" className="booking-icon-button" aria-label="Tháng sau" onClick={() => setMonth(shiftMonth(month, 1))}>›</button>
      </div>
      <div className="booking-calendar">
        {weekdays.map((day) => <span key={day} className="booking-weekday" aria-hidden="true">{day}</span>)}
        {Array.from({ length: firstColumn }, (_, index) => <span key={`blank-${index}`} aria-hidden="true" />)}
        {Array.from({ length: daysInMonth }, (_, index) => {
          const day = index + 1
          const date = `${prefix}-${String(day).padStart(2, '0')}`
          return (
            <button type="button" className="booking-picker-choice" key={date} aria-label={bookingDateLabel(date)}
              aria-current={date === today ? 'date' : undefined}
              aria-pressed={date === selected} disabled={date < today} onClick={() => onSelect(date)}>
              {day}
            </button>
          )
        })}
      </div>
    </section>
  )
}

export default function BookingCriteriaFields({ date, today, guests, capacity, onDate, onGuests }: {
  date: string
  today: string
  guests: string
  capacity: number
  onDate: (date: string) => void
  onGuests: (guests: string) => void
}) {
  const [picker, setPicker] = useState<'date' | null>(null)
  const dateButton = useRef<HTMLButtonElement>(null)
  const inputId = useId()
  const datePanel = useId()
  const guestCount = Number(guests)
  const displayDate = date === today ? `Hôm nay, ${bookingDateLabel(date)}` : bookingDateLabel(date)

  function changeGuests(delta: number) {
    const current = Number.isInteger(guestCount) ? guestCount : 1
    onGuests(String(Math.min(capacity, Math.max(1, current + delta))))
  }

  return (
    <div className="booking-criteria-fields" data-picker={picker ?? undefined}>
      <button className="booking-choice-card" type="button" ref={dateButton} aria-expanded={picker === 'date'}
        aria-controls={picker === 'date' ? datePanel : undefined} onClick={() => setPicker(picker === 'date' ? null : 'date')}>
        <span>Ngày đến</span><b>{displayDate}</b><span className="booking-choice-arrow" aria-hidden="true">›</span>
      </button>
      {picker === 'date' && (
        <DateChoices id={datePanel} selected={date} today={today} onSelect={(selection) => {
          onDate(selection)
          setPicker(null)
          dateButton.current?.focus()
        }} />
      )}
      <div className="booking-party">
        <label htmlFor={inputId}>Số khách</label>
        <div className="booking-party-stepper">
          <button type="button" className="booking-icon-button" disabled={guestCount <= 1} aria-label="Giảm số khách" onClick={() => changeGuests(-1)}>−</button>
          <input id={inputId} type="number" required min="1" max={capacity} value={guests} onChange={(event) => onGuests(event.target.value)} />
          <button type="button" className="booking-icon-button" disabled={guestCount >= capacity} aria-label="Tăng số khách" onClick={() => changeGuests(1)}>+</button>
        </div>
      </div>
    </div>
  )
}
