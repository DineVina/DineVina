// In-browser stand-in for the F6 backend (see docs/f6-event-inquiry-frontend.md).
// It enforces the same state machine and error codes the real API must return, so the UI
// can be built and demoed before the backend lands. Each portal origin keeps its own copy
// in localStorage, so customer and partner demo data are NOT shared across portals.
import type {
  CloseReasonCode, CustomerProposalAction, EventActorRole, EventInquiry, EventInquiryCreate,
  EventInquiryStatus, EventProposalDraft,
} from '../types/eventInquiry'
import { CLOSE_REASON_LABELS, eventBucket, isProposalExpired, latestProposal, proposalTotal } from '../types/eventInquiry'
import { EventInquiryApiError } from './eventInquiryError'
import { MOCK_VENUE_CAPACITY, customerSeed, partnerSeed } from './eventInquirySeed'

const STORAGE_KEY = 'dinevina:f6-mock:v1'
const SEEDED_KEY = 'dinevina:f6-mock:seeded-customers'

type Actor = { role: EventActorRole; id: string; name: string; venueIds?: string[] }

let memory: EventInquiry[] | null = null

function read(): EventInquiry[] {
  if (memory) return memory
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    memory = raw ? (JSON.parse(raw) as EventInquiry[]) : partnerSeed()
  } catch {
    memory = partnerSeed()
  }
  return memory
}

function write(items: EventInquiry[]) {
  memory = items
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
  } catch {
    // Storage may be unavailable (private mode); keep the in-memory copy.
  }
}

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T
const wait = () => new Promise((resolve) => window.setTimeout(resolve, 220))
const now = () => new Date().toISOString()
const todayVn = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())
const uid = () => Math.random().toString(36).slice(2, 10)

const fail = (status: number, code: EventInquiryApiError['detail']['code'], message?: string, extra = {}): never => {
  throw new EventInquiryApiError(status, { code, message, ...extra })
}

function visible(item: EventInquiry, actor: Actor) {
  if (actor.role === 'administrator') return true
  if (actor.role === 'customer') return item.customer_id === actor.id
  return (actor.venueIds ?? []).includes(item.venue_id)
}

async function mutate(id: string, actor: Actor, change: (item: EventInquiry) => void) {
  await wait()
  const items = read()
  const index = items.findIndex((entry) => entry.id === id)
  if (index < 0 || !visible(items[index], actor)) fail(404, 'NOT_FOUND')
  const next = clone(items[index])
  change(next)
  next.updated_at = now()
  const copy = [...items]
  copy[index] = next
  write(copy)
  return clone(next)
}

function move(item: EventInquiry, actor: Actor, allowed: EventInquiryStatus[], to: EventInquiryStatus, body: string) {
  if (!allowed.includes(item.status)) fail(409, 'INVALID_TRANSITION', `Không thể chuyển từ ${item.status} sang ${to}.`)
  item.history.push({
    id: uid(), kind: 'status', actor_role: actor.role, actor_name: actor.name,
    from_status: item.status, to_status: to, body, created_at: now(),
  })
  item.status = to
}

export async function mockListCustomer(actor: Actor) {
  await wait()
  let items = read()
  let seeded: string[] = []
  try { seeded = JSON.parse(localStorage.getItem(SEEDED_KEY) || '[]') as string[] } catch { seeded = [] }
  if (!seeded.includes(actor.id) && !items.some((item) => item.id === `evt-demo-${actor.id}`)) {
    items = [customerSeed(actor), ...items]
    write(items)
    try { localStorage.setItem(SEEDED_KEY, JSON.stringify([...seeded, actor.id])) } catch { /* ignore */ }
  }
  return clone(items.filter((item) => visible(item, actor)).sort((a, b) => b.updated_at.localeCompare(a.updated_at)))
}

export async function mockCreate(actor: Actor, payload: EventInquiryCreate, idempotencyKey: string) {
  await wait()
  const items = read()
  const duplicate = items.find((item) => item.id === `evt-${idempotencyKey}`)
  if (duplicate) return clone(duplicate)
  if (payload.preferred_date <= todayVn()) fail(422, 'VALIDATION_ERROR', 'Ngày tổ chức phải ở tương lai.', { field: 'preferred_date' })
  if (payload.party_size <= 0) fail(422, 'VALIDATION_ERROR', 'Số khách phải lớn hơn 0.', { field: 'party_size' })
  if (payload.budget_min_vnd > payload.budget_max_vnd) fail(422, 'VALIDATION_ERROR', 'Ngân sách tối thiểu phải nhỏ hơn hoặc bằng tối đa.', { field: 'budget' })
  const code = `EV-${1041 + items.length}`
  const created: EventInquiry = {
    ...payload, id: `evt-${idempotencyKey}`, inquiry_code: code, customer_id: actor.id, status: 'submitted', proposals: [],
    history: [{ id: uid(), kind: 'status', actor_role: 'customer', actor_name: actor.name, to_status: 'submitted', body: 'Gửi yêu cầu tiệc', created_at: now() }],
    created_at: now(), updated_at: now(),
  }
  if (payload.special_needs.trim()) {
    created.history.push({ id: uid(), kind: 'message', actor_role: 'customer', actor_name: actor.name, body: payload.special_needs.trim(), created_at: now() })
  }
  write([created, ...items])
  return clone(created)
}

export function mockReplyClarification(actor: Actor, id: string, body: string) {
  return mutate(id, actor, (item) => {
    if (!body.trim()) fail(422, 'VALIDATION_ERROR', 'Nội dung trả lời không được để trống.')
    item.history.push({ id: uid(), kind: 'message', actor_role: 'customer', actor_name: actor.name, body: body.trim(), created_at: now() })
    move(item, actor, ['clarification_requested'], 'under_review', 'Khách đã trả lời câu hỏi làm rõ')
  })
}

export function mockRespond(actor: Actor, id: string, version: number, action: CustomerProposalAction, note: string) {
  return mutate(id, actor, (item) => {
    const current = latestProposal(item)
    if (!current || current.version !== version) fail(409, 'STALE_VERSION')
    if (action === 'accept' && isProposalExpired(current!, todayVn())) fail(409, 'PROPOSAL_EXPIRED')
    if (action === 'request_revision' && !note.trim()) fail(422, 'VALIDATION_ERROR', 'Hãy cho nhà hàng biết bạn muốn chỉnh gì.')
    const to = action === 'accept' ? 'proposal_accepted' : action === 'decline' ? 'declined' : 'revision_requested'
    const label = action === 'accept' ? `Chấp nhận đề xuất v${version}` : action === 'decline' ? `Từ chối đề xuất v${version}` : note.trim()
    move(item, actor, ['proposal_sent'], to, label)
    current!.status = action === 'accept' ? 'accepted' : action === 'decline' ? 'declined' : 'revision_requested'
    current!.responded_at = now()
    if (note.trim()) current!.customer_note = note.trim()
  })
}

export async function mockListPartner(actor: Actor, venueId: string) {
  await wait()
  return clone(read().filter((item) => visible(item, actor) && (!venueId || item.venue_id === venueId))
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at)))
}

export function mockReview(actor: Actor, id: string) {
  return mutate(id, actor, (item) => move(item, actor, ['submitted', 'revision_requested'], 'under_review', 'Mở xem xét'))
}

export function mockClarify(actor: Actor, id: string, question: string) {
  return mutate(id, actor, (item) => {
    if (!question.trim()) fail(422, 'VALIDATION_ERROR', 'Không thể gửi nội dung trống.')
    move(item, actor, ['under_review'], 'clarification_requested', question.trim())
  })
}

export function mockClose(actor: Actor, id: string, reason: CloseReasonCode, explanation: string) {
  return mutate(id, actor, (item) => {
    if (!explanation.trim()) fail(422, 'VALIDATION_ERROR', 'Cần giải thích cho khách trước khi đóng yêu cầu.')
    move(item, actor, ['submitted', 'under_review', 'clarification_requested', 'revision_requested', 'proposal_accepted'],
      'closed_unavailable', `${CLOSE_REASON_LABELS[reason]}: ${explanation.trim()}`)
  })
}

export function mockSendProposal(actor: Actor, id: string, draft: EventProposalDraft) {
  return mutate(id, actor, (item) => {
    const previous = latestProposal(item)
    const resend = item.status === 'proposal_sent' && previous && isProposalExpired(previous, todayVn())
    if (item.status === 'submitted' || item.status === 'revision_requested') move(item, actor, [item.status], 'under_review', 'Mở xem xét')
    if (!resend && item.status !== 'under_review') fail(409, 'INVALID_TRANSITION')
    if (draft.price_vnd <= 0 || !Number.isInteger(draft.price_vnd)) fail(422, 'VALIDATION_ERROR', 'Giá phải là số nguyên dương (VND).', { field: 'price_vnd' })
    if (draft.start_time >= draft.end_time) fail(422, 'VALIDATION_ERROR', 'Giờ kết thúc phải sau giờ bắt đầu.', { field: 'end_time' })
    if (previous && previous.status === 'sent') previous.status = 'superseded'
    const version = (previous?.version ?? 0) + 1
    item.proposals.push({ ...draft, version, status: 'sent', total_vnd: proposalTotal(draft, item.party_size), created_at: now() })
    move(item, actor, ['under_review', 'proposal_sent'], 'proposal_sent', `Gửi đề xuất v${version}`)
  })
}

export function mockConfirm(actor: Actor, id: string, version: number) {
  return mutate(id, actor, (item) => {
    const accepted = latestProposal(item)
    if (!accepted || accepted.version !== version || accepted.status !== 'accepted') fail(409, 'STALE_VERSION')
    const capacity = MOCK_VENUE_CAPACITY[item.venue_id] ?? 40
    const held = read()
      .filter((other) => other.id !== item.id && other.venue_id === item.venue_id && eventBucket(other.status) === 'confirmed')
      .map(latestProposal)
      .filter((p) => p && p.event_date === accepted!.event_date && p.start_time < accepted!.end_time && accepted!.start_time < p.end_time)
      .reduce((sum, p) => sum + (p?.seats_reserved ?? 0), 0)
    const available = capacity - held
    if (accepted!.seats_reserved > available) {
      fail(409, 'CAPACITY_CONFLICT', `Chỉ còn ${available}/${capacity} chỗ, không đủ cho ${accepted!.seats_reserved} chỗ cần giữ.`, {
        available_seats: available, conflict_slot: `${accepted!.event_date} ${accepted!.start_time}`,
      })
    }
    move(item, actor, ['proposal_accepted'], 'confirmed', `Xác nhận tiệc theo đề xuất v${version}, giữ ${accepted!.seats_reserved} chỗ`)
  })
}

/** Remaining seats for the accepted interval (B9 capacity card). */
export async function mockCapacity(item: EventInquiry) {
  const proposal = latestProposal(item)
  const capacity = MOCK_VENUE_CAPACITY[item.venue_id] ?? 40
  if (!proposal) return { capacity, available: capacity }
  const held = read()
    .filter((other) => other.id !== item.id && other.venue_id === item.venue_id && other.status === 'confirmed')
    .map(latestProposal)
    .filter((p) => p && p.event_date === proposal.event_date && p.start_time < proposal.end_time && proposal.start_time < p.end_time)
    .reduce((sum, p) => sum + (p?.seats_reserved ?? 0), 0)
  return { capacity, available: capacity - held }
}
