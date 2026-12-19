// F6 API client. UI code only talks to this module.
// VITE_EVENT_INQUIRY_API=live  -> calls the FastAPI endpoints documented in docs/f6-event-inquiry-frontend.md
// anything else (default)      -> in-browser mock adapter (eventInquiryMock.ts) until the backend ships.
import type {
  CloseReasonCode, CustomerProposalAction, EventInquiry, EventInquiryCreate, EventProposalDraft,
} from '../types/eventInquiry'
import { buildBearerHeader } from './authApi'
import { apiFetch } from './client'
import { EventInquiryApiError } from './eventInquiryError'
import type { EventInquiryErrorDetail } from './eventInquiryError'
import * as mock from './eventInquiryMock'
import type { PartnerActor } from './staffReservationApi'
import { partnerHeaders } from './staffReservationApi'

export type EventCustomer = { id: string; name: string }

const viteEnv = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env ?? {}

export function eventInquiryApiMode(): 'live' | 'mock' {
  return viteEnv.VITE_EVENT_INQUIRY_API?.trim() === 'live' ? 'live' : 'mock'
}

const live = () => eventInquiryApiMode() === 'live'

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response
  try {
    response = await apiFetch(path, { cache: 'no-store', ...init })
  } catch {
    throw new EventInquiryApiError(0, { code: 'NETWORK_ERROR' })
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { detail?: unknown } | null
    const detail = body?.detail && typeof body.detail === 'object' && !Array.isArray(body.detail)
      ? (body.detail as EventInquiryErrorDetail) : {}
    throw new EventInquiryApiError(response.status, detail)
  }
  return (await response.json()) as T
}

const json = (headers: Record<string, string>, body: unknown, extra: Record<string, string> = {}): RequestInit => ({
  method: 'POST', headers: { ...headers, ...extra, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
})

function customerHeaders(customer: EventCustomer): Record<string, string> {
  return { ...buildBearerHeader(), 'X-User-Id': customer.id, 'X-User-Role': 'customer' }
}

const customerActor = (customer: EventCustomer) => ({ role: 'customer' as const, id: customer.id, name: customer.name })
const partnerActor = (actor: PartnerActor, name: string) => ({ role: 'partner_staff' as const, id: actor.userId, name, venueIds: actor.venueIds })
const enc = encodeURIComponent

// ---------- Customer ----------

export async function listMyEventInquiries(customer: EventCustomer): Promise<EventInquiry[]> {
  if (!live()) return mock.mockListCustomer(customerActor(customer))
  const page = await request<{ items: EventInquiry[] }>('/api/event-inquiries', { headers: customerHeaders(customer) })
  return page.items
}

export function createEventInquiry(customer: EventCustomer, payload: EventInquiryCreate, idempotencyKey: string) {
  if (!live()) return mock.mockCreate(customerActor(customer), payload, idempotencyKey)
  return request<EventInquiry>('/api/event-inquiries', json(customerHeaders(customer), payload, { 'Idempotency-Key': idempotencyKey }))
}

export function replyToClarification(customer: EventCustomer, inquiryId: string, body: string) {
  if (!live()) return mock.mockReplyClarification(customerActor(customer), inquiryId, body)
  return request<EventInquiry>(`/api/event-inquiries/${enc(inquiryId)}/messages`, json(customerHeaders(customer), { body }))
}

export function respondToProposal(
  customer: EventCustomer, inquiryId: string, version: number, action: CustomerProposalAction, note = '',
) {
  if (!live()) return mock.mockRespond(customerActor(customer), inquiryId, version, action, note)
  return request<EventInquiry>(
    `/api/event-inquiries/${enc(inquiryId)}/proposals/${version}/respond`,
    json(customerHeaders(customer), { action, note }),
  )
}

// ---------- Partner ----------

export async function listPartnerEventInquiries(actor: PartnerActor, staffName: string, venueId: string): Promise<EventInquiry[]> {
  if (!live()) return mock.mockListPartner(partnerActor(actor, staffName), venueId)
  const params = new URLSearchParams({ venue_id: venueId, page_size: '100' })
  const page = await request<{ items: EventInquiry[] }>(`/api/partner/event-inquiries?${params}`, { headers: partnerHeaders(actor) })
  return page.items
}

export function startEventReview(actor: PartnerActor, staffName: string, inquiryId: string) {
  if (!live()) return mock.mockReview(partnerActor(actor, staffName), inquiryId)
  return request<EventInquiry>(`/api/partner/event-inquiries/${enc(inquiryId)}/review`, json(partnerHeaders(actor), {}))
}

export function requestEventClarification(actor: PartnerActor, staffName: string, inquiryId: string, question: string) {
  if (!live()) return mock.mockClarify(partnerActor(actor, staffName), inquiryId, question)
  return request<EventInquiry>(`/api/partner/event-inquiries/${enc(inquiryId)}/clarification`, json(partnerHeaders(actor), { question }))
}

export function closeEventInquiry(
  actor: PartnerActor, staffName: string, inquiryId: string, reasonCode: CloseReasonCode, explanation: string,
) {
  if (!live()) return mock.mockClose(partnerActor(actor, staffName), inquiryId, reasonCode, explanation)
  return request<EventInquiry>(
    `/api/partner/event-inquiries/${enc(inquiryId)}/close`,
    json(partnerHeaders(actor), { reason_code: reasonCode, explanation }),
  )
}

export function sendEventProposal(actor: PartnerActor, staffName: string, inquiryId: string, draft: EventProposalDraft) {
  if (!live()) return mock.mockSendProposal(partnerActor(actor, staffName), inquiryId, draft)
  return request<EventInquiry>(`/api/partner/event-inquiries/${enc(inquiryId)}/proposals`, json(partnerHeaders(actor), draft))
}

export function confirmEventInquiry(actor: PartnerActor, staffName: string, inquiryId: string, version: number) {
  if (!live()) return mock.mockConfirm(partnerActor(actor, staffName), inquiryId, version)
  return request<EventInquiry>(`/api/partner/event-inquiries/${enc(inquiryId)}/confirm`, json(partnerHeaders(actor), { version }))
}

export type EventCapacityCheck = { capacity: number; available: number }

export function checkEventCapacity(actor: PartnerActor, inquiry: EventInquiry): Promise<EventCapacityCheck> {
  if (!live()) return mock.mockCapacity(inquiry)
  return request<EventCapacityCheck>(
    `/api/partner/event-inquiries/${enc(inquiry.id)}/capacity-check`,
    { headers: partnerHeaders(actor) },
  )
}

export function eventIdempotencyKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) => byte.toString(16).padStart(2, '0')).join('')
}
