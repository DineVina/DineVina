import { buildBearerHeader } from './authApi'
import { apiFetch } from './client'

export type EventProposal = { id: string; version: number; menu: string; room: string; price_vnd: number; terms: string; preferred_time: string; expires_at: string }
export type EventInquiry = {
  id: string; inquiry_code: string; venue_id: string; venue_name: string; customer_name: string
  customer_phone: string; occasion: string; preferred_date: string; preferred_time: string; party_size: number
  budget_min_vnd: number; budget_max_vnd: number; special_needs: string; status: string
  proposals: EventProposal[]; activities: { action: string; message: string; actor_role: string; created_at: string }[]
}

export function eventStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    New: 'Đã gửi', 'In discussion': 'Đang xem xét', 'Clarification requested': 'Cần làm rõ',
    'Revision requested': 'Yêu cầu chỉnh sửa', 'Proposal sent': 'Đã gửi đề xuất',
    'Customer accepted': 'Khách đã chấp nhận', Confirmed: 'Đã xác nhận', Closed: 'Đã đóng',
  }
  return labels[status] ?? status
}

export async function eventRequest<T>(path: string, body?: unknown): Promise<T> {
  const response = await apiFetch(`/api${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { ...buildBearerHeader(), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  if (!response.ok) {
    const data = await response.json().catch(() => null) as { detail?: { message?: string } } | null
    throw new Error(data?.detail?.message || `Yêu cầu không thành công (${response.status}).`)
  }
  return response.json() as Promise<T>
}
