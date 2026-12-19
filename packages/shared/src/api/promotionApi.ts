import { apiFetch } from './client'
import { adminHeaders, partnerHeaders, staffRequest } from './staffReservationApi'
import type { AdminActor, PartnerActor } from './staffReservationApi'
import type {
  AdminPromotionListResponse,
  PartnerPromotionListResponse,
  PromotionWritePayload,
  PublicPromotionListResponse,
  StaffPromotion,
} from '../types/promotion'

export async function fetchPublicPromotions(
  params?: { venueId?: string; kind?: string; page?: number; pageSize?: number },
  signal?: AbortSignal,
): Promise<PublicPromotionListResponse> {
  const qs = new URLSearchParams()
  if (params?.venueId) qs.set('venue_id', params.venueId)
  if (params?.kind) qs.set('kind', params.kind)
  if (params?.page) qs.set('page', String(params.page))
  if (params?.pageSize) qs.set('page_size', String(params.pageSize))
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  const response = await apiFetch(`/api/promotions${suffix}`, { signal, cache: 'no-store' })
  if (!response.ok) {
    throw new Error(`Không tải được danh sách ưu đãi (${response.status}).`)
  }
  return (await response.json()) as PublicPromotionListResponse
}

export function fetchPartnerPromotions(
  actor: PartnerActor,
  venueId: string,
  status?: string,
  signal?: AbortSignal,
): Promise<PartnerPromotionListResponse> {
  const qs = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : ''
  return staffRequest<PartnerPromotionListResponse>(
    `/api/partner/venues/${encodeURIComponent(venueId)}/promotions${qs}`,
    { headers: partnerHeaders(actor), signal, cache: 'no-store' },
  )
}

export function createPartnerPromotionDraft(
  actor: PartnerActor,
  venueId: string,
  payload: PromotionWritePayload,
): Promise<StaffPromotion> {
  return staffRequest<StaffPromotion>(
    `/api/partner/venues/${encodeURIComponent(venueId)}/promotions`,
    {
      method: 'POST',
      headers: { ...partnerHeaders(actor), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  )
}

export function updatePartnerPromotion(
  actor: PartnerActor,
  venueId: string,
  promotionId: string,
  payload: PromotionWritePayload,
): Promise<StaffPromotion> {
  return staffRequest<StaffPromotion>(
    `/api/partner/venues/${encodeURIComponent(venueId)}/promotions/${encodeURIComponent(promotionId)}`,
    {
      method: 'PUT',
      headers: { ...partnerHeaders(actor), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  )
}

export function submitPartnerPromotion(
  actor: PartnerActor,
  venueId: string,
  promotionId: string,
  expectedRevision?: number,
): Promise<StaffPromotion> {
  return staffRequest<StaffPromotion>(
    `/api/partner/venues/${encodeURIComponent(venueId)}/promotions/${encodeURIComponent(promotionId)}/submit`,
    {
      method: 'POST',
      headers: { ...partnerHeaders(actor), 'Content-Type': 'application/json' },
      body: JSON.stringify(expectedRevision ? { expected_revision: expectedRevision } : {}),
    },
  )
}

export function withdrawPartnerPromotion(
  actor: PartnerActor,
  venueId: string,
  promotionId: string,
  reason = '',
): Promise<StaffPromotion> {
  return staffRequest<StaffPromotion>(
    `/api/partner/venues/${encodeURIComponent(venueId)}/promotions/${encodeURIComponent(promotionId)}/withdraw`,
    {
      method: 'POST',
      headers: { ...partnerHeaders(actor), 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason }),
    },
  )
}

export function fetchAdminPromotions(
  actor: AdminActor,
  params?: { status?: string; venueId?: string; q?: string; page?: number; pageSize?: number },
  signal?: AbortSignal,
): Promise<AdminPromotionListResponse> {
  const qs = new URLSearchParams()
  if (params?.status) qs.set('status', params.status)
  if (params?.venueId) qs.set('venue_id', params.venueId)
  if (params?.q) qs.set('q', params.q)
  if (params?.page) qs.set('page', String(params.page))
  if (params?.pageSize) qs.set('page_size', String(params.pageSize))
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return staffRequest<AdminPromotionListResponse>(`/api/admin/promotions${suffix}`, {
    headers: adminHeaders(actor),
    signal,
    cache: 'no-store',
  })
}

export function approveAdminPromotion(
  actor: AdminActor,
  promotionId: string,
  payload?: { revision_id?: string; expected_revision?: number; note?: string },
): Promise<StaffPromotion> {
  return staffRequest<StaffPromotion>(
    `/api/admin/promotions/${encodeURIComponent(promotionId)}/approve`,
    {
      method: 'POST',
      headers: { ...adminHeaders(actor), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload ?? {}),
    },
  )
}

export function rejectAdminPromotion(
  actor: AdminActor,
  promotionId: string,
  payload: { revision_id?: string; expected_revision?: number; reason: string },
): Promise<StaffPromotion> {
  return staffRequest<StaffPromotion>(
    `/api/admin/promotions/${encodeURIComponent(promotionId)}/reject`,
    {
      method: 'POST',
      headers: { ...adminHeaders(actor), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  )
}

export function suspendAdminPromotion(
  actor: AdminActor,
  promotionId: string,
  reason: string,
): Promise<StaffPromotion> {
  return staffRequest<StaffPromotion>(
    `/api/admin/promotions/${encodeURIComponent(promotionId)}/suspend`,
    {
      method: 'POST',
      headers: { ...adminHeaders(actor), 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason }),
    },
  )
}

export function toVnDatetimeLocal(isoString: string): string {
  const dt = new Date(isoString)
  if (Number.isNaN(dt.getTime())) return ''
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(dt)
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]))
  const hour = map.hour === '24' ? '00' : map.hour
  return `${map.year}-${map.month}-${map.day}T${hour}:${map.minute}`
}

export function defaultPromoWindowVn(): { startsAt: string; endsAt: string } {
  const now = Date.now()
  return {
    startsAt: toVnDatetimeLocal(new Date(now - 60 * 60_000).toISOString()),
    endsAt: toVnDatetimeLocal(new Date(now + 7 * 86_400_000).toISOString()),
  }
}
