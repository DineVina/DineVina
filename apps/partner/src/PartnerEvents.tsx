import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { eventRequest, eventStatusLabel } from '@dinevina/shared'
import type { EventInquiry } from '@dinevina/shared'

export default function PartnerEvents() {
  const [items, setItems] = useState<EventInquiry[]>([])
  const [selected, setSelected] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const refresh = () => eventRequest<EventInquiry[]>('/partner/event-inquiries').then(setItems)
  useEffect(() => { refresh().catch((err: Error) => setError(err.message)) }, [])
  const current = items.find((item) => item.id === selected)
  async function send(path: string, data: unknown) {
    if (!current) return
    setBusy(true); setError('')
    try { await eventRequest(`/partner/event-inquiries/${current.id}/${path}`, data); setMessage(''); await refresh() }
    catch (err) { setError(err instanceof Error ? err.message : 'Không cập nhật được yêu cầu.') }
    finally { setBusy(false) }
  }
  async function submitProposal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const expiry = new Date(String(form.get('expires')))
    if (Number.isNaN(expiry.getTime())) { setError('Thời hạn đề xuất không hợp lệ.'); return }
    await send('proposal', { menu: String(form.get('menu')), room: String(form.get('room')), price_vnd: Number(form.get('price')), terms: String(form.get('terms')), preferred_time: String(form.get('time')), expires_at: expiry.toISOString() })
  }
  return <div className="feature-form">
    <h2>Yêu cầu tiệc</h2>
    {error && <p role="alert">{error}</p>}
    <label>Chọn yêu cầu<select value={selected} onChange={(event) => setSelected(event.target.value)}><option value="">Chọn yêu cầu</option>{items.map((item) => <option key={item.id} value={item.id}>{item.inquiry_code} · {item.venue_name} · {eventStatusLabel(item.status)}</option>)}</select></label>
    {!items.length && <p>Chưa có yêu cầu tiệc.</p>}
    {current && <div>
      <h3>{current.occasion} · {current.party_size} khách</h3>
      <p>{current.venue_name} · {current.preferred_date} {current.preferred_time} · {current.customer_name} · {current.customer_phone}</p>
      <p>Ngân sách: {current.budget_min_vnd.toLocaleString('vi-VN')} – {current.budget_max_vnd.toLocaleString('vi-VN')} ₫</p><p>{current.special_needs}</p>
      <h4>Lịch sử trao đổi</h4>{current.activities.map((a, i) => <p key={`${a.created_at}-${i}`}>{a.actor_role}: {a.message || a.action}</p>)}
      {current.proposals.map((p) => <p key={p.id}>v{p.version}: {p.menu} · {p.room} · {p.price_vnd.toLocaleString('vi-VN')} ₫ · {p.terms}</p>)}
      {['New', 'In discussion', 'Clarification requested', 'Revision requested', 'Proposal sent'].includes(current.status) && <>
        <label>Câu hỏi hoặc lý do<textarea value={message} onChange={(e) => setMessage(e.target.value)} /></label>
        <button type="button" disabled={busy || !message.trim()} onClick={() => void send('actions/clarify', { message })}>Yêu cầu làm rõ</button>
        <button type="button" disabled={busy || !message.trim()} onClick={() => void send('actions/close', { message })}>Đóng yêu cầu</button>
        <form className="feature-form" onSubmit={submitProposal}><h4>Gửi đề xuất mới</h4>
          <label>Thực đơn<textarea name="menu" required /></label><label>Phòng / khu vực<input name="room" required /></label>
          <label>Tổng giá (₫)<input name="price" type="number" min="0" required /></label><label>Giờ tổ chức<input name="time" type="time" step="1800" required /></label>
          <label>Điều khoản<textarea name="terms" required /></label><label>Hiệu lực đến<input name="expires" type="datetime-local" required /></label>
          <button type="submit" disabled={busy}>Gửi đề xuất</button>
        </form>
      </>}
      {current.status === 'Customer accepted' && <button type="button" disabled={busy} onClick={() => void send('confirm', {})}>Kiểm tra sức chứa và xác nhận tiệc</button>}
    </div>}
  </div>
}
