// F6 — Event inquiries & proposals. Shapes follow src/specs/009-f6-event-inquiries/spec.md
// and docs/f6-event-inquiry-frontend.md (API contract for the backend).

export type EventInquiryStatus =
  | 'submitted'
  | 'under_review'
  | 'clarification_requested'
  | 'proposal_sent'
  | 'revision_requested'
  | 'proposal_accepted'
  | 'confirmed'
  | 'declined'
  | 'closed_unavailable'
  | 'cancelled'

export type EventActorRole = 'customer' | 'partner_staff' | 'administrator' | 'system'

export type EventPricingMode = 'per_guest' | 'package'

export type EventProposalStatus = 'sent' | 'revision_requested' | 'accepted' | 'declined' | 'superseded'

export type EventProposal = {
  version: number
  status: EventProposalStatus
  menu_summary: string
  area: string
  pricing_mode: EventPricingMode
  /** Price per guest (per_guest) or package price (package), positive integer VND. */
  price_vnd: number
  total_vnd: number
  terms: string
  /** YYYY-MM-DD, last day the customer can accept. */
  valid_until: string
  event_date: string
  /** HH:MM aligned to 30-minute slots. */
  start_time: string
  end_time: string
  seats_reserved: number
  created_at: string
  responded_at?: string
  customer_note?: string
}

export type EventHistoryEntry = {
  id: string
  kind: 'status' | 'message'
  actor_role: EventActorRole
  actor_name: string
  from_status?: EventInquiryStatus
  to_status?: EventInquiryStatus
  body: string
  created_at: string
}

export type EventInquiry = {
  id: string
  inquiry_code: string
  venue_id: string
  venue_name: string
  customer_id: string
  customer_name: string
  customer_phone: string
  customer_email: string
  contact_preference: 'email' | 'phone'
  occasion: string
  preferred_date: string
  preferred_time: string
  party_size: number
  budget_min_vnd: number
  budget_max_vnd: number
  special_needs: string
  status: EventInquiryStatus
  proposals: EventProposal[]
  history: EventHistoryEntry[]
  created_at: string
  updated_at: string
}

export type EventInquiryCreate = {
  venue_id: string
  venue_name: string
  occasion: string
  preferred_date: string
  preferred_time: string
  party_size: number
  budget_min_vnd: number
  budget_max_vnd: number
  special_needs: string
  contact_preference: 'email' | 'phone'
  customer_name: string
  customer_phone: string
  customer_email: string
}

export type EventProposalDraft = Pick<
  EventProposal,
  'menu_summary' | 'area' | 'pricing_mode' | 'price_vnd' | 'terms' | 'valid_until' | 'event_date' | 'start_time' | 'end_time' | 'seats_reserved'
>

export type CustomerProposalAction = 'accept' | 'decline' | 'request_revision'

export type CloseReasonCode = 'date_full' | 'over_capacity' | 'budget_mismatch' | 'other'

export type PartnerEventBucket = 'open' | 'confirmed' | 'closed'

export const OPEN_EVENT_STATUSES: EventInquiryStatus[] = [
  'submitted', 'under_review', 'clarification_requested', 'proposal_sent', 'revision_requested', 'proposal_accepted',
]
export const CLOSED_EVENT_STATUSES: EventInquiryStatus[] = ['declined', 'closed_unavailable', 'cancelled']

export function eventBucket(status: EventInquiryStatus): PartnerEventBucket {
  if (status === 'confirmed') return 'confirmed'
  return CLOSED_EVENT_STATUSES.includes(status) ? 'closed' : 'open'
}

const customerLabels: Record<EventInquiryStatus, string> = {
  submitted: 'Chờ đề xuất',
  under_review: 'Nhà hàng đang xem xét',
  clarification_requested: 'Cần bạn làm rõ',
  proposal_sent: 'Đã gửi đề xuất',
  revision_requested: 'Đã xin chỉnh sửa',
  proposal_accepted: 'Chờ nhà hàng xác nhận',
  confirmed: 'Đã chốt',
  declined: 'Bạn đã từ chối',
  closed_unavailable: 'Nhà hàng không phục vụ được',
  cancelled: 'Đã hủy',
}

const partnerLabels: Record<EventInquiryStatus, string> = {
  submitted: 'Mới gửi',
  under_review: 'Đang xem xét',
  clarification_requested: 'Đã yêu cầu làm rõ',
  proposal_sent: 'Đã gửi đề xuất',
  revision_requested: 'Khách yêu cầu chỉnh sửa',
  proposal_accepted: 'Khách đã chấp nhận',
  confirmed: 'Đã xác nhận tiệc',
  declined: 'Khách từ chối',
  closed_unavailable: 'Đóng · không phục vụ',
  cancelled: 'Đã hủy',
}

export function eventStatusLabel(status: EventInquiryStatus, audience: 'customer' | 'partner') {
  return (audience === 'customer' ? customerLabels : partnerLabels)[status] ?? status
}

/** CSS modifier for `.event-chip` — matches Figma chip colours. */
export function eventStatusTone(status: EventInquiryStatus): 'info' | 'warn' | 'ok' | 'muted' | 'danger' {
  if (status === 'under_review' || status === 'submitted') return 'info'
  if (status === 'clarification_requested' || status === 'revision_requested') return 'warn'
  if (status === 'proposal_accepted' || status === 'confirmed') return 'ok'
  if (status === 'proposal_sent') return 'muted'
  return 'danger'
}

const proposalLabels: Record<EventProposalStatus, string> = {
  sent: 'Đã gửi',
  revision_requested: 'Khách xin chỉnh sửa',
  accepted: 'Đã chấp nhận',
  declined: 'Khách từ chối',
  superseded: 'Đã thay thế',
}

export function proposalStatusLabel(status: EventProposalStatus) {
  return proposalLabels[status] ?? status
}

export const CLOSE_REASON_LABELS: Record<CloseReasonCode, string> = {
  date_full: 'Ngày đã kín',
  over_capacity: 'Vượt sức chứa',
  budget_mismatch: 'Ngân sách không phù hợp',
  other: 'Khác',
}

const vnd = new Intl.NumberFormat('vi-VN')

export function formatVnd(value: number) {
  return `${vnd.format(value)} ₫`
}

/** "8–10 triệu" style short budget label. */
export function budgetRangeLabel(min: number, max: number) {
  const toM = (value: number) => `${Number((value / 1_000_000).toFixed(1)).toLocaleString('vi-VN')}`
  if (!min && !max) return 'Chưa nêu ngân sách'
  if (!max) return `Từ ${toM(min)} triệu`
  return `${toM(min)}–${toM(max)} triệu`
}

export function proposalTotal(draft: Pick<EventProposal, 'pricing_mode' | 'price_vnd'>, partySize: number) {
  return draft.pricing_mode === 'per_guest' ? draft.price_vnd * partySize : draft.price_vnd
}

export function latestProposal(inquiry: EventInquiry): EventProposal | undefined {
  return inquiry.proposals[inquiry.proposals.length - 1]
}

export function isProposalExpired(proposal: EventProposal, today: string) {
  return proposal.valid_until < today
}

export function shortDate(date: string) {
  const [y, m, d] = date.split('-')
  return d && m ? `${d}/${m}/${y}` : date
}

const stampFormat = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', hourCycle: 'h23',
})

/** "14:05 · 19/12" in Asia/Ho_Chi_Minh. */
export function historyStamp(iso: string) {
  const parts = Object.fromEntries(stampFormat.formatToParts(new Date(iso)).map((part) => [part.type, part.value]))
  return `${parts.hour}:${parts.minute} · ${parts.day}/${parts.month}`
}

/** 30-minute slot options between 10:00 and 23:00. */
export const EVENT_TIME_OPTIONS = Array.from({ length: 27 }, (_, index) => {
  const minutes = 10 * 60 + index * 30
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${minutes % 60 === 0 ? '00' : '30'}`
})
