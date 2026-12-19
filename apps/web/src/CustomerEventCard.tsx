import { useState } from 'react'
import {
  budgetRangeLabel, eventStatusLabel, eventStatusTone, formatVnd, historyStamp, isProposalExpired,
  latestProposal, shortDate, todayInVietnam,
} from '@dinevina/shared'
import type { EventInquiry, EventInquiryStatus, EventProposal } from '@dinevina/shared'

const THREAD_STATUSES: EventInquiryStatus[] = ['clarification_requested', 'revision_requested', 'proposal_sent', 'closed_unavailable', 'confirmed']

export type CardIntent =
  | { kind: 'accept' | 'decline'; inquiry: EventInquiry; proposal: EventProposal }
  | { kind: 'revise'; inquiry: EventInquiry; proposal: EventProposal; note: string }
  | { kind: 'reply'; inquiry: EventInquiry; body: string }

function ProposalSummary({ proposal, partySize }: { proposal: EventProposal; partySize: number }) {
  const unit = proposal.pricing_mode === 'per_guest' ? `${formatVnd(proposal.price_vnd)}/khách · ` : ''
  return (
    <div className="event-proposal-box">
      <h5>
        <span>Đề xuất v{proposal.version} · {proposal.area}</span>
        <span>{formatVnd(proposal.total_vnd)}</span>
      </h5>
      <p>{proposal.menu_summary}</p>
      <p>
        {shortDate(proposal.event_date)} · {proposal.start_time}–{proposal.end_time} · giữ {proposal.seats_reserved} chỗ
        {proposal.seats_reserved !== partySize && ` (nhóm bạn ${partySize} khách)`} · {unit}tổng {formatVnd(proposal.total_vnd)}
      </p>
      <p>{proposal.terms}</p>
      <p><small>Hiệu lực đến {shortDate(proposal.valid_until)}</small></p>
    </div>
  )
}

export default function CustomerEventCard({
  inquiry,
  busy,
  onIntent,
}: {
  inquiry: EventInquiry
  busy: boolean
  onIntent: (intent: CardIntent) => void
}) {
  const [mode, setMode] = useState<'idle' | 'revise' | 'reply'>('idle')
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const proposal = latestProposal(inquiry)
  const expired = proposal ? isProposalExpired(proposal, todayInVietnam()) : false
  const accepted = inquiry.history.slice().reverse().find((entry) => entry.to_status === 'proposal_accepted')
  // Show messages and the partner/customer notes that explain a status change; the chip already shows the rest.
  const thread = inquiry.history.filter((entry) => entry.kind === 'message'
    || (entry.to_status !== undefined && THREAD_STATUSES.includes(entry.to_status)))
  const question = inquiry.status === 'clarification_requested'
    ? inquiry.history.slice().reverse().find((entry) => entry.to_status === 'clarification_requested')
    : undefined

  function submitText() {
    if (!text.trim()) {
      setError(mode === 'reply' ? 'Hãy nhập câu trả lời cho nhà hàng.' : 'Hãy cho nhà hàng biết bạn muốn chỉnh gì.')
      return
    }
    setError('')
    if (mode === 'reply') onIntent({ kind: 'reply', inquiry, body: text.trim() })
    else if (proposal) onIntent({ kind: 'revise', inquiry, proposal, note: text.trim() })
  }

  return (
    <article className="event-card" aria-labelledby={`event-${inquiry.id}`}>
      <div className="record-title">
        <h4 id={`event-${inquiry.id}`}>{inquiry.occasion} · {inquiry.venue_name}</h4>
        <span className={`event-chip ${eventStatusTone(inquiry.status)}`}>{eventStatusLabel(inquiry.status, 'customer')}</span>
      </div>
      <p className="event-card-meta">
        {inquiry.inquiry_code} · {shortDate(inquiry.preferred_date)} · {inquiry.party_size} khách · {budgetRangeLabel(inquiry.budget_min_vnd, inquiry.budget_max_vnd)}
      </p>

      {thread.length > 0 && (
        <div className="event-thread" aria-label="Lịch sử trao đổi">
          {thread.map((entry) => (
            <span key={entry.id}>
              {entry.actor_role === 'customer' ? 'Bạn' : 'Nhà hàng'}: {entry.body}
              <small>{historyStamp(entry.created_at)}</small>
            </span>
          ))}
        </div>
      )}

      {proposal && ['proposal_sent', 'proposal_accepted', 'confirmed'].includes(inquiry.status) && (
        <ProposalSummary proposal={proposal} partySize={inquiry.party_size} />
      )}

      {inquiry.status === 'proposal_sent' && proposal && (
        expired ? (
          <div className="event-banner info" role="status">Đề xuất đã hết hiệu lực ngày {shortDate(proposal.valid_until)}. Bạn có thể xin nhà hàng gửi đề xuất mới.</div>
        ) : mode === 'idle' && (
          <div className="event-actions">
            <button type="button" className="primary-button small" disabled={busy} onClick={() => onIntent({ kind: 'accept', inquiry, proposal })}>Chấp nhận đề xuất</button>
            <button type="button" className="event-secondary-button" disabled={busy} onClick={() => { setMode('revise'); setText('') }}>Xin chỉnh sửa</button>
            <button type="button" className="event-link-button" disabled={busy} onClick={() => onIntent({ kind: 'decline', inquiry, proposal })}>Từ chối</button>
          </div>
        )
      )}

      {inquiry.status === 'proposal_sent' && expired && mode === 'idle' && (
        <div className="event-actions">
          <button type="button" className="event-secondary-button" disabled={busy} onClick={() => { setMode('revise'); setText('Xin nhà hàng gửi lại đề xuất mới.') }}>Xin đề xuất mới</button>
        </div>
      )}

      {question && mode === 'idle' && (
        <div className="event-actions">
          <button type="button" className="primary-button small" disabled={busy} onClick={() => { setMode('reply'); setText('') }}>Trả lời nhà hàng</button>
        </div>
      )}

      {mode !== 'idle' && (
        <div className="event-inline-form">
          <label htmlFor={`event-text-${inquiry.id}`} className="field-label">
            {mode === 'reply' ? 'Câu trả lời của bạn' : 'Bạn muốn nhà hàng chỉnh gì?'}
          </label>
          <textarea
            id={`event-text-${inquiry.id}`}
            value={text}
            maxLength={1000}
            onChange={(event) => setText(event.target.value)}
            aria-invalid={Boolean(error)}
            placeholder={mode === 'reply' ? 'Ví dụ: Mình muốn dùng set menu, kết thúc khoảng 21:00.' : 'Ví dụ: Có thể giảm còn 300k/khách và thêm món tráng miệng không?'}
          />
          {error && <span className="event-field-error" role="alert">{error}</span>}
          <div className="event-actions">
            <button type="button" className="primary-button small" disabled={busy} onClick={submitText}>
              {busy ? 'Đang gửi…' : mode === 'reply' ? 'Gửi trả lời' : 'Gửi yêu cầu chỉnh sửa'}
            </button>
            <button type="button" className="event-secondary-button" disabled={busy} onClick={() => { setMode('idle'); setError('') }}>Hủy</button>
          </div>
        </div>
      )}

      {inquiry.status === 'proposal_accepted' && accepted && (
        <p className="event-accepted-note">✓ Bạn đã chấp nhận lúc {historyStamp(accepted.created_at)}. Nhà hàng sẽ kiểm tra sức chứa và xác nhận tiệc.</p>
      )}
      {inquiry.status === 'confirmed' && (
        <p className="event-accepted-note">✓ Tiệc đã được xác nhận. Điều khoản trên đã được khóa; mọi thay đổi vui lòng liên hệ hotline nhà hàng.</p>
      )}
    </article>
  )
}
