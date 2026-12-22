import { useEffect, useState } from 'react'
import { EVENT_END_TIME_SLOTS, EVENT_TIME_SLOTS, loadAvailability } from '@dinevina/shared'
import type { AvailabilitySlot } from '@dinevina/shared'

type CapacitySnapshot = { key: string; slots: AvailabilitySlot[] | null }

export function useProposalCapacity(venueId: string, date: string, start: string, end: string, enabled: boolean) {
  const [snapshot, setSnapshot] = useState<CapacitySnapshot | null>(null)
  const [revision, setRevision] = useState(0)
  const key = `${venueId}/${date}/${revision}`

  useEffect(() => {
    if (!enabled || !date) return
    const controller = new AbortController()
    void loadAvailability(venueId, date, 1, controller.signal).then(
      (slots) => { if (!controller.signal.aborted) setSnapshot({ key, slots }) },
      () => { if (!controller.signal.aborted) setSnapshot({ key, slots: null }) },
    )
    return () => controller.abort()
  }, [venueId, date, enabled, key])

  const first = EVENT_TIME_SLOTS.indexOf(start)
  const last = EVENT_END_TIME_SLOTS.indexOf(end) + 1
  let capacity: number | null = null
  let capacityMessage = 'Đang kiểm tra số ghế còn trống…'
  if (first < 0 || last <= first) {
    capacity = 0
    capacityMessage = 'Giờ kết thúc phải sau giờ bắt đầu.'
  } else if (snapshot?.key === key) {
    if (snapshot.slots === null) {
      capacityMessage = 'Chưa tải được chỗ trống. Hệ thống sẽ kiểm tra lại khi gửi báo giá.'
    } else {
      const slots = snapshot.slots
      capacity = Math.min(...EVENT_TIME_SLOTS.slice(first, last).map((time) => {
        const slot = slots.find((item) => item.time === time)
        return slot?.status === 'Available' && !slot.is_blocked ? (slot.remaining_capacity ?? 0) : 0
      }))
      capacityMessage = capacity > 0
        ? `Còn tối đa ${capacity} ghế trong toàn bộ khoảng thời gian đã chọn. Chỗ chỉ được giữ khi xác nhận tiệc.`
        : 'Khoảng thời gian đã chọn có khung giờ không còn chỗ hoặc không phục vụ.'
    }
  }
  const checking = enabled && Boolean(date) && snapshot?.key !== key
  return { capacity, capacityMessage, checking, refresh: () => setRevision((value) => value + 1) }
}
