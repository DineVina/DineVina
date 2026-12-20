import type { Locale } from '../i18n/types'
import { buildBearerHeader } from './authApi'
import { apiFetch } from './client'

export type BookingLocation = {
  id: string
  name: string
  area: string
  address: string
  image: string
  hours: string
  maxCapacity?: number
}

export type AvailabilitySlot = {
  time: string
  status: string
  is_blocked: boolean
}

export type Reservation = {
  id: string
  reservation_code: string
  venue_name: string
  venue_hotline: string
  reserved_date: string
  reserved_time: string
  party_size: number
  special_requests: string
  status: string
  response_deadline: string
  cancellation_deadline: string
  status_history: {
    id: string
    to_state: string
    actor_role: string
    reason: string
    created_at: string
  }[]
}

type ReservationPage = {
  items: Reservation[]
  total: number
  page: number
  page_size: number
}

export type ReservationRequest = {
  venue_id: string
  reserved_date: string
  reserved_time: string
  party_size: number
  customer_name: string
  customer_phone: string
  customer_email?: string
  special_requests: string
}

type ErrorDetail = {
  code?: string
  suggested_slots?: string[]
  venue_hotline?: string
}

export class ReservationApiError extends Error {
  constructor(readonly status: number, readonly detail: ErrorDetail = {}) {
    super('Reservation API request failed')
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const controller = new AbortController()
  const abort = () => controller.abort()
  const callerSignal = options?.signal
  if (callerSignal?.aborted) abort()
  else callerSignal?.addEventListener('abort', abort, { once: true })

  const timeout = window.setTimeout(abort, 20_000)
  try {
    const response = await apiFetch(path, { ...options, signal: controller.signal })
    if (!response.ok) {
      const body: { detail?: unknown } | null = await response.json().catch(() => null)
      const detail = body?.detail
      throw new ReservationApiError(
        response.status,
        detail && typeof detail === 'object' && !Array.isArray(detail) ? (detail as ErrorDetail) : {},
      )
    }
    return (await response.json()) as T
  } finally {
    window.clearTimeout(timeout)
    callerSignal?.removeEventListener('abort', abort)
  }
}

function customerHeaders(_customerId?: string): Record<string, string> {
  return {
    ...buildBearerHeader(),
  }
}

export async function loadAvailability(venueId: string, date: string, partySize: number, signal: AbortSignal) {
  const params = new URLSearchParams({ date, party_size: String(partySize) })
  const result = await request<{ slots: AvailabilitySlot[] }>(
    `/api/venues/${encodeURIComponent(venueId)}/availability?${params}`,
    { signal, cache: 'no-store' },
  )
  return result.slots
}

export function submitReservation(customerId: string, data: ReservationRequest, key: string) {
  return request<Reservation>('/api/reservations', {
    method: 'POST',
    headers: { ...customerHeaders(customerId), 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...data, idempotency_key: key }),
  })
}

export function listReservations(customerId: string, page: number, signal: AbortSignal) {
  return request<ReservationPage>(`/api/reservations?page=${page}`, {
    headers: customerHeaders(customerId),
    signal,
    cache: 'no-store',
  })
}

export function getReservation(customerId: string, id: string, signal?: AbortSignal) {
  return request<Reservation>(`/api/reservations/${encodeURIComponent(id)}`, {
    headers: customerHeaders(customerId),
    signal,
    cache: 'no-store',
  })
}

export function cancelReservation(customerId: string, id: string, reason: string) {
  return request<Reservation>(`/api/reservations/${encodeURIComponent(id)}/cancel`, {
    method: 'POST',
    headers: { ...customerHeaders(customerId), 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason }),
  })
}

export function reservationKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

const timeZone = 'Asia/Ho_Chi_Minh'
const dateInputFormat = new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short' })
const deadlineFormats: Record<Locale, Intl.DateTimeFormat> = {
  vi: new Intl.DateTimeFormat('vi-VN', { timeZone, dateStyle: 'short', timeStyle: 'short' }),
  en: new Intl.DateTimeFormat('en-GB', { timeZone, dateStyle: 'short', timeStyle: 'short' }),
}

export function todayInVietnam() {
  return dateInputFormat.format(new Date())
}

export function bookingDateLabel(date: string) {
  return date.split('-').reverse().join('/')
}

export function deadlineLabel(timestamp: string, locale: Locale = 'vi') {
  return deadlineFormats[locale].format(new Date(timestamp))
}

const statusLabelsVi: Record<string, string> = {
  'Pending confirmation': 'Chờ xác nhận',
  Confirmed: 'Đã xác nhận',
  Declined: 'Đã từ chối',
  Expired: 'Hết hạn xác nhận',
  'Cancelled by customer': 'Khách đã hủy',
  'Cancelled by restaurant': 'Nhà hàng đã hủy',
  Completed: 'Hoàn tất',
  'No-show': 'Khách không đến',
}

const statusLabelsEn: Record<string, string> = {
  'Pending confirmation': 'Pending confirmation',
  Confirmed: 'Confirmed',
  Declined: 'Declined',
  Expired: 'Expired',
  'Cancelled by customer': 'Cancelled by customer',
  'Cancelled by restaurant': 'Cancelled by restaurant',
  Completed: 'Completed',
  'No-show': 'No-show',
}

export function statusLabel(status: string, locale: Locale = 'vi') {
  const map = locale === 'en' ? statusLabelsEn : statusLabelsVi
  return map[status] ?? statusLabelsVi[status] ?? status
}

export function reservationError(error: unknown, fallback: string, locale: Locale = 'vi') {
  if (!(error instanceof ReservationApiError)) return fallback
  const en = locale === 'en'
  if (error.status === 401) return en ? 'Customer session is invalid. Please sign in again.' : 'Phiên thực khách không hợp lệ. Hãy đăng nhập lại.'
  if (error.status === 403 || error.detail.code === 'RESERVATION_NOT_FOUND') return en ? 'You cannot open this reservation request.' : 'Bạn không thể mở yêu cầu đặt bàn này.'
  if (error.detail.code === 'VENUE_NOT_FOUND') return en ? 'This restaurant is not currently accepting bookings on DineVina.' : 'Nhà hàng hiện không nhận yêu cầu qua DineVina.'
  if (error.status === 404) return en ? 'Reservation service is currently unavailable.' : 'Dịch vụ đặt bàn chưa khả dụng.'
  switch (error.detail.code) {
    case 'PARTY_SIZE_OUT_OF_RANGE':
    case 'PARTY_SIZE_EXCEEDS_CAPACITY':
      return en ? 'Party size exceeds this restaurant’s allowed limit.' : 'Số khách vượt quá giới hạn cho phép của nhà hàng.'
    case 'PAST_DATE':
    case 'PAST_DATETIME':
      return en ? 'Please choose a date and time in the future.' : 'Vui lòng chọn ngày và giờ chưa qua.'
    case 'INVALID_DATE':
    case 'INVALID_DATETIME':
    case 'INVALID_SLOT':
      return en ? 'This time slot is no longer valid. Please check available slots.' : 'Khung giờ không còn hợp lệ. Hãy kiểm tra lại các giờ còn chỗ.'
    case 'SLOT_FULL':
      return en ? 'The selected time slot is full for your party.' : 'Khung giờ vừa chọn đã hết chỗ cho nhóm của bạn.'
    case 'SLOT_BLOCKED':
      return en ? 'The selected time slot is temporarily blocked. Please choose another time.' : 'Khung giờ vừa chọn đang tạm khóa nhận bàn. Hãy chọn khung giờ khác.'
    case 'VENUE_CLOSED':
      return en ? 'The restaurant is closed on the selected date.' : 'Nhà hàng đóng cửa vào ngày bạn đã chọn.'
    case 'INSUFFICIENT_CAPACITY':
      return en ? 'This slot does not have enough capacity for your request.' : 'Sức chứa khung giờ không đủ cho yêu cầu này.'
    case 'CANCELLATION_CUTOFF_PASSED':
      return en ? 'The online cancellation deadline has passed. You can contact the restaurant directly.' : 'Đã qua hạn hủy trực tuyến. Bạn có thể liên hệ trực tiếp với nhà hàng.'
    case 'INVALID_STATE_TRANSITION':
      return en ? 'The reservation status has changed. Cancellation cannot be applied.' : 'Trạng thái đã thay đổi. Yêu cầu hủy không được áp dụng.'
    default:
      return error.status === 422
        ? (en ? 'Please check the information you entered.' : 'Vui lòng kiểm tra lại các thông tin đã nhập.')
        : fallback
  }
}
