import { useEffect, useState } from 'react'
import { eventRequest, eventStatusLabel } from '@dinevina/shared'
import type { EventInquiry } from '@dinevina/shared'

export default function CustomerEvents() {
  const [events, setEvents] = useState<EventInquiry[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const refresh = () => eventRequest<EventInquiry[]>('/event-inquiries').then(setEvents)
  useEffect(() => { refresh().catch((err: Error) => setError(err.message)).finally(() => setLoading(false)) }, [])
  async function action(event: EventInquiry, path: string, body: unknown) {
    setBusy(true); setError('')
    try { await eventRequest(`/event-inquiries/${event.id}/${path}`, body); setMessage(''); await refresh() }
    catch (err) { setError(err instanceof Error ? err.message : 'Không cập nhật được yêu cầu.') }
    finally { setBusy(false) }
  }
  return <div>
    <div className="detail-section-heading"><div><h3>Yêu cầu tiệc & trao đổi</h3><p>Theo dõi đề xuất, điều kiện và lịch sử hội thoại</p></div><span>{events.length} yêu cầu</span></div>
    {loading && <p role="status">Đang tải yêu cầu tiệc…</p>}
    {error && <p role="alert">{error}</p>}
    {!loading && !events.length && !error && <p>Bạn chưa gửi yêu cầu sự kiện.</p>}
    <div className="event-request-list">{events.map((event) => {
      const proposal = event.proposals.at(-1)
      return <article key={event.id}>
        <div className="record-title"><h4>{event.occasion} · {event.venue_name}</h4><span>{eventStatusLabel(event.status)}</span></div>
        <p>{event.inquiry_code} · {event.preferred_date} · {event.party_size} khách</p>
        {event.activities.map((a, i) => <p key={`${a.created_at}-${i}`}>{a.actor_role === 'customer' ? 'Bạn' : 'Nhà hàng'}: {a.message || a.action}</p>)}
        {proposal && <div><h5>Đề xuất v{proposal.version}</h5><p>{proposal.menu} · {proposal.room}</p><p>{proposal.price_vnd.toLocaleString('vi-VN')} ₫ · {proposal.preferred_time}</p><p>{proposal.terms}</p><p>Hiệu lực: {new Date(proposal.expires_at).toLocaleString('vi-VN')}</p></div>}
        {event.status === 'Proposal sent' && proposal && <button type="button" disabled={busy} onClick={() => { if (window.confirm('Chấp nhận đề xuất này?')) void action(event, 'accept', { proposal_id: proposal.id }) }}>Chấp nhận đề xuất</button>}
        {(event.status === 'Clarification requested' || event.status === 'Proposal sent') && <div><label>Phản hồi<textarea value={message} onChange={(e) => setMessage(e.target.value)} /></label><button type="button" disabled={busy || !message.trim()} onClick={() => void action(event, event.status === 'Proposal sent' ? 'actions/revise' : 'actions/reply', { message })}>Gửi phản hồi</button></div>}
      </article>
    })}</div>
  </div>
}
