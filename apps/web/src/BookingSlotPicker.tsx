import type { AvailabilitySlot } from '@dinevina/shared'
import type { BookingCriteria } from './BookingModal'

export function isBookable(slot: AvailabilitySlot) {
  return slot.status.toLowerCase() === 'available' && !slot.is_blocked
}

function minutesAt(time: string) {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

function slotStatusLabel(slot: AvailabilitySlot) {
  if (slot.status === 'Blocked' || slot.is_blocked) return 'Không khả dụng · Tạm khóa'
  if (slot.status === 'Past') return 'Không khả dụng · Đã qua'
  if (slot.status === 'Sold out') return 'Không khả dụng · Hết chỗ'
  return 'Không khả dụng'
}

function sortByPreference(slots: AvailabilitySlot[], preferredTime: string) {
  if (!preferredTime) return slots
  const preferred = minutesAt(preferredTime)
  return [...slots].sort((left, right) => Number(isBookable(right)) - Number(isBookable(left))
    || Math.abs(minutesAt(left.time) - preferred) - Math.abs(minutesAt(right.time) - preferred))
}

export default function BookingSlotPicker({ criteria, slots, suggestions, isDemo, onChoose }: {
  criteria: BookingCriteria
  slots: AvailabilitySlot[]
  suggestions: string[]
  isDemo: boolean
  onChoose: (time: string) => void
}) {
  const bookable = slots.filter(isBookable)
  const unavailablePreference = Boolean(criteria.preferredTime && !bookable.some((slot) => slot.time === criteria.preferredTime))
  const displayedSlots = sortByPreference(slots, criteria.preferredTime).filter((slot) => !suggestions.includes(slot.time))

  return (
    <>
      {suggestions.length > 0 && (
        <div className="reservation-options" role="group" aria-label="Giờ thay thế">
          <span>Khung giờ gần nhất còn chỗ:</span>
          {suggestions.map((slot) => <button type="button" className="outline-button" key={slot} onClick={() => onChoose(slot)}>{slot}</button>)}
        </div>
      )}
      {unavailablePreference && bookable.length > 0 && (
        <p role="status">Khung {criteria.preferredTime} không khả dụng. Các giờ còn chỗ gần nhất được đưa lên đầu.</p>
      )}
      {displayedSlots.length > 0 && (
        <div className="reservation-slots" role="group" aria-label="Chọn giờ đến">
          {displayedSlots.map((slot) => (
            <button type="button" key={slot.time} disabled={!isBookable(slot)}
              data-preferred={slot.time === criteria.preferredTime && isBookable(slot) ? 'true' : undefined}
              onClick={() => onChoose(slot.time)}>
              <b>{slot.time}</b>
              {!isBookable(slot) && <span>{slotStatusLabel(slot)}</span>}
            </button>
          ))}
        </div>
      )}
      {bookable.length === 0 && suggestions.length === 0 && <p role="status">Quán chưa có khung giờ phù hợp cho {criteria.partySize} khách vào ngày này.</p>}
      {bookable.length > 0 && <p className="booking-availability-note">{isDemo ? 'Các khung giờ là dữ liệu mô phỏng.' : 'Giờ Việt Nam. Quán sẽ kiểm tra lại chỗ trống khi bạn gửi yêu cầu.'}</p>}
    </>
  )
}
