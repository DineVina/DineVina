import { PARTNER_DASHBOARD_PAGE_SIZE } from '../constants'
import { partnerHeaders, staffRequest } from './staffReservationApi'
import type { PartnerActor } from './staffReservationApi'

export type OperatingHour = {
  day_of_week: number
  open_time: string
  close_time: string
  is_active: boolean
}

export type BlockedSlot = {
  id: string
  blocked_date: string
  start_time: string
  end_time: string
  reason: string
  status: string
  created_by?: string
  created_at?: string | null
  cancelled_by?: string | null
  cancelled_at?: string | null
  affected_pending_reservation_ids?: string[]
}

export type AvailabilitySettings = {
  venue_id: string
  venue_name: string
  max_capacity: number
  default_slot_capacity: number
  revision: number
  updated_by?: string
  updated_at?: string | null
  operating_hours: OperatingHour[]
  blocked_slots: BlockedSlot[]
}

export type PartnerDashboard = {
  summary: {
    pending_reservations: number
    confirmed_today: number
    open_event_inquiries: number
    seats_reserved_today: number
    active_blocked_slots_next_7_days: number
    nearest_response_deadline: string | null
  }
  reservation_queue: {
    total: number
    page: number
    page_size: number
    items: Array<{
      id: string
      reservation_code: string
      customer_name: string
      customer_phone: string
      reserved_date: string
      reserved_time: string
      party_size: number
      status: string
      special_requests: string
      response_deadline: string | null
    }>
  }
  event_queue: {
    total: number
    items: Array<{
      id: string
      inquiry_code: string
      customer_name: string
      occasion: string
      preferred_date: string
      party_size: number
      budget_min_vnd: number
      budget_max_vnd: number
      status: string
      last_message_preview: string
    }>
  }
}

export function getPartnerAvailabilitySettings(
  actor: PartnerActor,
  venueId: string,
  signal?: AbortSignal,
): Promise<AvailabilitySettings> {
  return staffRequest<AvailabilitySettings>(
    `/api/partner/venues/${encodeURIComponent(venueId)}/availability-settings`,
    { headers: partnerHeaders(actor), signal, cache: 'no-store' },
  )
}

export function savePartnerAvailabilitySettings(
  actor: PartnerActor,
  venueId: string,
  payload: {
    default_slot_capacity: number
    operating_hours: OperatingHour[]
    expected_revision: number
  },
): Promise<AvailabilitySettings> {
  return staffRequest<AvailabilitySettings>(
    `/api/partner/venues/${encodeURIComponent(venueId)}/availability-settings`,
    {
      method: 'PUT',
      headers: { ...partnerHeaders(actor), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  )
}

export function getPartnerDashboard(
  actor: PartnerActor,
  venueId: string,
  params: { page: number; pageSize?: number; status?: string; date?: string; query?: string },
  signal?: AbortSignal,
): Promise<PartnerDashboard> {
  const qs = new URLSearchParams({
    page: String(params.page),
    page_size: String(params.pageSize ?? PARTNER_DASHBOARD_PAGE_SIZE),
  })
  if (params.status) qs.set('status', params.status)
  if (params.date) qs.set('date', params.date)
  if (params.query) qs.set('query', params.query)
  return staffRequest<PartnerDashboard>(
    `/api/partner/venues/${encodeURIComponent(venueId)}/dashboard?${qs.toString()}`,
    { headers: partnerHeaders(actor), signal, cache: 'no-store' },
  )
}

export function createPartnerBlockedSlot(
  actor: PartnerActor,
  venueId: string,
  payload: { blocked_date: string; start_time: string; end_time: string; reason: string },
): Promise<BlockedSlot> {
  return staffRequest<BlockedSlot>(
    `/api/partner/venues/${encodeURIComponent(venueId)}/blocked-slots`,
    {
      method: 'POST',
      headers: { ...partnerHeaders(actor), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  )
}

export function cancelPartnerBlockedSlot(
  actor: PartnerActor,
  venueId: string,
  blockedSlotId: string,
): Promise<BlockedSlot> {
  return staffRequest<BlockedSlot>(
    `/api/partner/venues/${encodeURIComponent(venueId)}/blocked-slots/${encodeURIComponent(blockedSlotId)}`,
    { method: 'DELETE', headers: partnerHeaders(actor) },
  )
}
