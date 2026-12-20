import { buildBearerHeader } from './authApi'
import { apiFetch } from './client'

export type EventProposal = {
  id: string
  version: number
  menu_summary: string
  area: string
  price_vnd: number
  terms: string
  event_date: string
  start_time: string
  end_time: string
  seats_to_reserve: number
  expires_at: string
  is_expired: boolean
  created_by: string
  created_at: string
}

export type EventAllocation = {
  id: string
  proposal_id: string
  slot_date: string
  slot_time: string
  seats_reserved: number
  status: string
  created_at: string
  released_at: string | null
  released_by: string | null
}

export type EventActivity = {
  id: string
  actor_id: string
  actor_role: string
  action: string
  from_status: string | null
  to_status: string | null
  proposal_id: string | null
  message: string
  created_at: string
}

export type EventInquiry = {
  id: string
  inquiry_code: string
  venue_id: string
  venue_name: string
  venue_max_capacity: number
  customer_id: string
  customer_name: string
  customer_phone: string
  occasion: string
  preferred_date: string
  preferred_time: string
  party_size: number
  budget_min_vnd: number
  budget_max_vnd: number
  special_needs: string
  status: string
  version: number
  accepted_proposal_id: string | null
  confirmed_proposal_id: string | null
  closed_reason: string
  cancellation_pending: boolean
  cancellation_requested_by: string | null
  cancellation_requested_role: string | null
  cancellation_reason: string
  cancellation_requested_at: string | null
  cancellation_decision_reason: string
  cancellation_decided_by: string | null
  cancellation_decided_at: string | null
  last_message_preview: string
  created_at: string
  updated_at: string
  proposals: EventProposal[]
  allocations: EventAllocation[]
  activities: EventActivity[]
}

export type CreateEventInquiryInput = {
  venue_id: string
  customer_name: string
  customer_phone: string
  occasion: string
  preferred_date: string
  preferred_time: string
  party_size: number
  budget_min_vnd: number
  budget_max_vnd: number
  special_needs: string
  idempotency_key?: string
}

export type CreateEventProposalInput = {
  menu_summary: string
  area: string
  price_vnd: number
  terms: string
  event_date: string
  start_time: string
  end_time: string
  seats_to_reserve: number
  expires_at: string
  expected_version?: number
}

export class EventApiError extends Error {
  status: number
  code?: string
  detail?: Record<string, unknown>

  constructor(status: number, message: string, code?: string, detail?: Record<string, unknown>) {
    super(message)
    this.status = status
    this.code = code
    this.detail = detail
  }
}

export const EVENT_TIME_SLOTS: string[] = Array.from({ length: 48 }, (_, idx) => {
  const hour = String(Math.floor(idx / 2)).padStart(2, '0')
  const minute = idx % 2 === 0 ? '00' : '30'
  return `${hour}:${minute}`
})

export const EVENT_END_TIME_SLOTS: string[] = [...EVENT_TIME_SLOTS.slice(1), '24:00']

export function eventStatusLabel(status: string): string {
  const map: Record<string, string> = {
    New: 'Đã gửi',
    Submitted: 'Đã gửi',
    'In discussion': 'Đang xem xét',
    'Under review': 'Đang xem xét',
    'Clarification requested': 'Cần làm rõ',
    'Proposal sent': 'Đã gửi đề xuất',
    'Revision requested': 'Xin chỉnh sửa',
    'Proposal accepted': 'Khách đã chấp nhận',
    'Event confirmed': 'Đã xác nhận',
    Closed: 'Đã đóng',
    Cancelled: 'Đã hủy',
  }
  return map[status] ?? status
}

export function eventStatusTone(status: string): string {
  if (status === 'Event confirmed') return 'confirmed'
  if (status === 'Proposal accepted' || status === 'Proposal sent') return 'pending'
  if (status === 'Closed' || status === 'Cancelled') return 'declined'
  if (status === 'Clarification requested' || status === 'Revision requested') return 'warning'
  return 'info'
}

export function eventActionLabel(action: string): string {
  const map: Record<string, string> = {
    submitted: 'Gửi yêu cầu',
    review_started: 'Bắt đầu xem xét',
    clarification_requested: 'Yêu cầu làm rõ',
    clarification_replied: 'Khách phản hồi làm rõ',
    proposal_sent: 'Gửi báo giá',
    revision_requested: 'Xin chỉnh sửa báo giá',
    proposal_declined: 'Từ chối báo giá',
    proposal_accepted: 'Chấp nhận báo giá',
    event_confirmed: 'Xác nhận tiệc & giữ chỗ',
    closed_unavailable: 'Đóng yêu cầu',
    cancellation_requested: 'Gửi yêu cầu hủy tiệc',
    cancellation_approved: 'Duyệt hủy & nhả chỗ',
    cancellation_rejected: 'Từ chối hủy tiệc',
  }
  return map[action] ?? action
}

export function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}đ`
}

export async function eventApiRequest<T>(
  path: string,
  options?: { method?: 'GET' | 'POST'; body?: unknown; idempotencyKey?: string },
): Promise<T> {
  const method = options?.method ?? (options?.body === undefined ? 'GET' : 'POST')
  const headers: Record<string, string> = { ...buildBearerHeader() }
  if (options?.body !== undefined) headers['Content-Type'] = 'application/json'
  if (options?.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey

  const response = await apiFetch(`/api${path}`, {
    method,
    headers,
    ...(options?.body === undefined ? {} : { body: JSON.stringify(options.body) }),
  })
  if (!response.ok) {
    const raw = (await response.json().catch(() => null)) as {
      detail?: { code?: string; message?: string } | Array<{ msg?: string }> | string
    } | null
    const detail = raw?.detail
    if (Array.isArray(detail)) {
      const msg = detail.map((d) => d.msg).filter(Boolean).join('; ')
      throw new EventApiError(response.status, msg || 'Dữ liệu chưa hợp lệ.', 'VALIDATION_ERROR')
    }
    if (detail && typeof detail === 'object') {
      throw new EventApiError(
        response.status,
        detail.message || `Yêu cầu thất bại (${response.status}).`,
        detail.code,
        detail as Record<string, unknown>,
      )
    }
    throw new EventApiError(
      response.status,
      typeof detail === 'string' ? detail : `Yêu cầu thất bại (${response.status}).`,
    )
  }
  return response.json() as Promise<T>
}

export function listCustomerEvents(): Promise<EventInquiry[]> {
  return eventApiRequest<EventInquiry[]>('/event-inquiries')
}

export function createEventInquiry(input: CreateEventInquiryInput): Promise<EventInquiry> {
  return eventApiRequest<EventInquiry>('/event-inquiries', {
    method: 'POST',
    body: input,
    idempotencyKey: input.idempotency_key,
  })
}

export function customerEventAction(
  inquiryId: string,
  action: 'reply' | 'revise' | 'decline' | 'accept' | 'cancellation-requests',
  body: Record<string, unknown>,
): Promise<EventInquiry> {
  return eventApiRequest<EventInquiry>(`/event-inquiries/${inquiryId}/${action}`, {
    method: 'POST',
    body,
  })
}

export function listPartnerEvents(params?: {
  venue_id?: string
  status?: string
  q?: string
}): Promise<EventInquiry[]> {
  const sp = new URLSearchParams()
  if (params?.venue_id) sp.set('venue_id', params.venue_id)
  if (params?.status) sp.set('status', params.status)
  if (params?.q) sp.set('q', params.q)
  const qs = sp.toString()
  return eventApiRequest<EventInquiry[]>(`/partner/event-inquiries${qs ? `?${qs}` : ''}`)
}

export function partnerEventAction(
  inquiryId: string,
  action:
    | 'review'
    | 'clarify'
    | 'close'
    | 'proposals'
    | 'confirm'
    | 'cancellation-requests'
    | 'cancellation-requests/decide',
  body: Record<string, unknown>,
): Promise<EventInquiry> {
  return eventApiRequest<EventInquiry>(`/partner/event-inquiries/${inquiryId}/${action}`, {
    method: 'POST',
    body,
  })
}

export function listAdminEvents(params?: {
  venue_id?: string
  status?: string
  q?: string
}): Promise<EventInquiry[]> {
  const sp = new URLSearchParams()
  if (params?.venue_id) sp.set('venue_id', params.venue_id)
  if (params?.status) sp.set('status', params.status)
  if (params?.q) sp.set('q', params.q)
  const qs = sp.toString()
  return eventApiRequest<EventInquiry[]>(`/admin/event-inquiries${qs ? `?${qs}` : ''}`)
}

export function adminDecideEventCancellation(
  inquiryId: string,
  body: { decision: 'approve' | 'reject'; reason: string; expected_version?: number },
): Promise<EventInquiry> {
  return eventApiRequest<EventInquiry>(
    `/admin/event-inquiries/${inquiryId}/cancellation-requests/decide`,
    { method: 'POST', body },
  )
}
