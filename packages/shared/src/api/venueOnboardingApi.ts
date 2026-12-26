import { adminHeaders, partnerHeaders, staffRequest } from './staffReservationApi'
import type { AdminActor, PartnerActor } from './staffReservationApi'
import type {
  AdminVenueListResponse,
  PartnerVenueListResponse,
  StaffVenueItem,
  VenueWritePayload,
} from '../types/venueOnboarding'

export function uploadVenueCover(actor: PartnerActor, file: File): Promise<{ url: string }> {
  return staffRequest('/api/partner/venue-cover-images', {
    method: 'POST', headers: { ...partnerHeaders(actor), 'Content-Type': file.type || 'application/octet-stream' }, body: file,
  })
}

export function fetchPartnerVenues(
  actor: PartnerActor,
  status?: string,
  signal?: AbortSignal,
): Promise<PartnerVenueListResponse> {
  const qs = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : ''
  return staffRequest<PartnerVenueListResponse>(`/api/partner/venues${qs}`, {
    headers: partnerHeaders(actor),
    signal,
    cache: 'no-store',
  })
}

export function fetchPartnerVenueDetail(
  actor: PartnerActor,
  venueId: string,
  signal?: AbortSignal,
): Promise<StaffVenueItem> {
  return staffRequest<StaffVenueItem>(`/api/partner/venues/${encodeURIComponent(venueId)}`, {
    headers: partnerHeaders(actor),
    signal,
    cache: 'no-store',
  })
}

export function createPartnerVenueDraft(
  actor: PartnerActor,
  payload: VenueWritePayload,
): Promise<StaffVenueItem> {
  return staffRequest<StaffVenueItem>('/api/partner/venues', {
    method: 'POST',
    headers: { ...partnerHeaders(actor), 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export function updatePartnerVenueDraft(
  actor: PartnerActor,
  venueId: string,
  payload: VenueWritePayload,
): Promise<StaffVenueItem> {
  return staffRequest<StaffVenueItem>(`/api/partner/venues/${encodeURIComponent(venueId)}`, {
    method: 'PUT',
    headers: { ...partnerHeaders(actor), 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export function submitPartnerVenue(
  actor: PartnerActor,
  venueId: string,
  expectedRevision?: number,
): Promise<StaffVenueItem> {
  return staffRequest<StaffVenueItem>(
    `/api/partner/venues/${encodeURIComponent(venueId)}/submit`,
    {
      method: 'POST',
      headers: { ...partnerHeaders(actor), 'Content-Type': 'application/json' },
      body: JSON.stringify(expectedRevision ? { expected_revision: expectedRevision } : {}),
    },
  )
}

export function fetchAdminVenues(
  actor: AdminActor,
  params?: { status?: string; district?: string; q?: string; page?: number; pageSize?: number },
  signal?: AbortSignal,
): Promise<AdminVenueListResponse> {
  const qs = new URLSearchParams()
  if (params?.status) qs.set('status', params.status)
  if (params?.district) qs.set('district', params.district)
  if (params?.q) qs.set('q', params.q)
  if (params?.page) qs.set('page', String(params.page))
  if (params?.pageSize) qs.set('page_size', String(params.pageSize))
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return staffRequest<AdminVenueListResponse>(`/api/admin/venues${suffix}`, {
    headers: adminHeaders(actor),
    signal,
    cache: 'no-store',
  })
}

export function fetchAdminVenueDetail(
  actor: AdminActor,
  venueId: string,
  signal?: AbortSignal,
): Promise<StaffVenueItem> {
  return staffRequest<StaffVenueItem>(`/api/admin/venues/${encodeURIComponent(venueId)}`, {
    headers: adminHeaders(actor),
    signal,
    cache: 'no-store',
  })
}

export function approveAdminVenue(
  actor: AdminActor,
  venueId: string,
  payload?: { revision_id?: string; expected_revision?: number; note?: string },
): Promise<StaffVenueItem> {
  return staffRequest<StaffVenueItem>(
    `/api/admin/venues/${encodeURIComponent(venueId)}/approve`,
    {
      method: 'POST',
      headers: { ...adminHeaders(actor), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload ?? {}),
    },
  )
}

export function returnAdminVenue(
  actor: AdminActor,
  venueId: string,
  payload: { revision_id?: string; expected_revision?: number; reason: string },
): Promise<StaffVenueItem> {
  return staffRequest<StaffVenueItem>(
    `/api/admin/venues/${encodeURIComponent(venueId)}/return`,
    {
      method: 'POST',
      headers: { ...adminHeaders(actor), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  )
}

export function suspendAdminVenue(
  actor: AdminActor,
  venueId: string,
  reason: string,
): Promise<StaffVenueItem> {
  return staffRequest<StaffVenueItem>(
    `/api/admin/venues/${encodeURIComponent(venueId)}/suspend`,
    {
      method: 'POST',
      headers: { ...adminHeaders(actor), 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason }),
    },
  )
}
