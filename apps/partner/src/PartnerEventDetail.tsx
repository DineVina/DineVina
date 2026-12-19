import {
  budgetRangeLabel, eventStatusLabel, eventStatusTone, formatVnd, historyStamp, latestProposal, shortDate,
} from '@dinevina/shared'
import type { EventCapacityCheck, EventInquiry } from '@dinevina/shared'

export type DetailAction = 'clarify' | 'close' | 'compose' | 'confirm'

function ProposalTerms({ inquiry }: { inquiry: EventInquiry }) {
  const proposal = latestProposal(inquiry)
  if (!proposal) return null
  const accepted = proposal.status === 'accepted'
  const unit = proposal.pricing_mode === 'per_guest' ? `${formatVnd(proposal.price_vnd)}/khách · ` : 'Trọn gói · '
  return (
    <>
      <div className="event-detail-head">
        <b>{accepted ? 'Đề xuất đã được chấp nhận' : 'Đề xuất mới nhất'} · v{proposal.version}</b>
        {inquiry.status === 'confirmed' ? <span className="event-chip muted">Đã khóa</span>
          : proposal.responded_at && accepted ? <span className="event-chip info">Chấp nhận {historyStamp(proposal.responded_at)}</span> : null}
      </div>
      <dl className="event-dl">
        <div><dt>Thực đơn</dt><dd>{proposal.menu_summary}</dd></div>
        <div><dt>Phòng / khu vực</dt><dd>{proposal.area}</dd></div>
        <div><dt>Giá</dt><dd>{unit}{formatVnd(proposal.total_vnd)}</dd></div>
        <div><dt>Ngày · giờ · chỗ giữ</dt><dd>{shortDate(proposal.event_date)} · {proposal.start_time}–{proposal.end_time} · {proposal.seats_reserved} chỗ</dd></div>
        <div><dt>Điều khoản</dt><dd>{proposal.terms}</dd></div>
        <div><dt>Hiệu lực</dt><dd>Đến {shortDate(proposal.valid_until)}</dd></div>
      </dl>
    </>
  )
}

export default function PartnerEventDetail({
  inquiry, busy, capacity, banner, onAction,
}: {
  inquiry: EventInquiry
  busy: boolean
  capacity: EventCapacityCheck | null
  banner: { tone: 'ok' | 'error'; title: string; body: string } | null
  onAction: (action: DetailAction) => void
}) {
  const proposal = latestProposal(inquiry)
  const showTerms = Boolean(proposal) && ['proposal_sent', 'proposal_accepted', 'confirmed', 'declined'].includes(inquiry.status)
  const checksCapacity = proposal && ['proposal_accepted', 'confirmed'].includes(inquiry.status)
  const enough = capacity && proposal ? capacity.available >= proposal.seats_reserved : true
  const canClose = ['submitted', 'under_review', 'clarification_requested', 'revision_requested'].includes(inquiry.status) || (inquiry.status === 'proposal_accepted' && !enough)

  return (
    <section className="event-detail" aria-labelledby="event-detail-title">
      <div className="event-detail-head">
        <div>
          <p className="eyebrow">Yêu cầu {inquiry.inquiry_code}</p>
          <h2 id="event-detail-title">{inquiry.occasion} · {inquiry.party_size} khách</h2>
        </div>
        <span className={`event-chip ${eventStatusTone(inquiry.status)}`}>{eventStatusLabel(inquiry.status, 'partner')}</span>
      </div>

      {banner && (
        <div className={`event-banner ${banner.tone}`} role={banner.tone === 'error' ? 'alert' : 'status'}>
          <b>{banner.title}</b>{banner.body}
        </div>
      )}

      {showTerms ? <ProposalTerms inquiry={inquiry} /> : (
        <dl className="event-dl">
          <div><dt>Dịp</dt><dd>{inquiry.occasion}</dd></div>
          <div><dt>Số khách</dt><dd>{inquiry.party_size} người</dd></div>
          <div><dt>Ngày mong muốn</dt><dd>{shortDate(inquiry.preferred_date)} · {inquiry.preferred_time}</dd></div>
          <div><dt>Ngân sách</dt><dd>{budgetRangeLabel(inquiry.budget_min_vnd, inquiry.budget_max_vnd)}</dd></div>
          <div><dt>Khách hàng</dt><dd>{inquiry.customer_name}</dd></div>
          <div><dt>Liên hệ ({inquiry.contact_preference === 'email' ? 'ưu tiên email' : 'ưu tiên điện thoại'})</dt><dd>{[inquiry.customer_phone, inquiry.customer_email].filter(Boolean).join(' · ') || 'Qua DineVina'}</dd></div>
        </dl>
      )}

      {!showTerms && inquiry.special_needs && (
        <div className="event-needs"><small>Nhu cầu đặc biệt</small>{inquiry.special_needs}</div>
      )}

      {checksCapacity && proposal && (
        <div className={`event-capacity ${capacity ? (enough ? 'ok' : 'bad') : ''}`} aria-live="polite">
          <div>
            <b>Kiểm tra sức chứa · {proposal.area.split('·')[0].trim()} · {shortDate(proposal.event_date)} {proposal.start_time}</b>
            <p>
              {!capacity ? 'Đang kiểm tra…'
                : inquiry.status === 'confirmed' ? `✓ Đã giữ ${proposal.seats_reserved}/${capacity.capacity} chỗ cho tiệc này`
                  : enough ? `✓ Còn ${capacity.available}/${capacity.capacity} chỗ — đủ cho ${proposal.seats_reserved} chỗ cần giữ. Sẽ kiểm tra lại khi xác nhận.`
                    : `✕ Còn ${capacity.available}/${capacity.capacity} chỗ — không đủ cho ${proposal.seats_reserved} chỗ cần giữ`}
            </p>
          </div>
        </div>
      )}

      <div>
        <p className="event-section-label">Dòng thời gian</p>
        <ol className="event-timeline">
          {inquiry.history.map((entry) => (
            <li key={entry.id} className={entry.actor_role === 'customer' ? 'customer' : ''}>
              <div>
                {entry.kind === 'status' && entry.to_status ? `${entry.body} › ${eventStatusLabel(entry.to_status, 'partner')}` : `Tin nhắn: ${entry.body}`}
                <small>{historyStamp(entry.created_at)} · {entry.actor_role === 'customer' ? 'Khách hàng' : entry.actor_name}</small>
              </div>
            </li>
          ))}
        </ol>
      </div>

      <div className="event-detail-footer">
        {canClose && <button type="button" className="event-danger-button" disabled={busy} onClick={() => onAction('close')}>Đóng · không phục vụ được</button>}
        <span className="spacer" />
        {inquiry.status === 'under_review' && (
          <>
            <button type="button" className="event-secondary-button" disabled={busy} onClick={() => onAction('clarify')}>Yêu cầu làm rõ</button>
            <button type="button" className="primary-button small" disabled={busy} onClick={() => onAction('compose')}>Soạn đề xuất</button>
          </>
        )}
        {inquiry.status === 'revision_requested' && (
          <button type="button" className="primary-button small" disabled={busy} onClick={() => onAction('compose')}>Soạn đề xuất v{(proposal?.version ?? 0) + 1}</button>
        )}
        {inquiry.status === 'clarification_requested' && <small>Đang chờ khách trả lời câu hỏi làm rõ.</small>}
        {inquiry.status === 'proposal_sent' && <small>Đang chờ khách phản hồi đề xuất v{proposal?.version}.</small>}
        {inquiry.status === 'proposal_accepted' && (enough
          ? <button type="button" className="primary-button small" disabled={busy || !capacity} onClick={() => onAction('confirm')}>{busy ? 'Đang xác nhận…' : 'Xác nhận tiệc'}</button>
          : <button type="button" className="primary-button small" disabled={busy} onClick={() => onAction('compose')}>Đề xuất ngày khác (v{(proposal?.version ?? 0) + 1})</button>)}
        {inquiry.status === 'confirmed' && <small>Mọi thay đổi sau khi xác nhận cần liên hệ khách qua hotline.</small>}
      </div>
    </section>
  )
}
