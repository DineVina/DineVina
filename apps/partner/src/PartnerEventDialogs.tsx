import { useState } from 'react'
import { CLOSE_REASON_LABELS, ReservationDialog } from '@dinevina/shared'
import type { CloseReasonCode, EventInquiry } from '@dinevina/shared'

/** B7-a1 — ask the customer to clarify. */
export function ClarifyDialog({
  inquiry, busy, error, onCancel, onSubmit,
}: {
  inquiry: EventInquiry
  busy: boolean
  error: string
  onCancel: () => void
  onSubmit: (question: string) => void
}) {
  const [question, setQuestion] = useState('')
  const [touched, setTouched] = useState(false)
  const empty = !question.trim()

  return (
    <ReservationDialog label="Yêu cầu khách làm rõ" className="event-confirm-dialog" busy={busy} onClose={onCancel}>
      <h3>Yêu cầu khách làm rõ</h3>
      <p>{inquiry.inquiry_code} sẽ chuyển sang “Đã yêu cầu làm rõ” và khách được thông báo.</p>
      <form onSubmit={(event) => { event.preventDefault(); setTouched(true); if (!empty) onSubmit(question.trim()) }}>
        <label>
          Câu hỏi cho khách *
          <textarea value={question} maxLength={1000} onChange={(event) => setQuestion(event.target.value)} aria-invalid={touched && empty}
            placeholder="1) Anh/chị muốn dùng set menu hay gọi món? 2) Có cần trang trí không? 3) Giờ kết thúc dự kiến?" />
        </label>
        <p className="event-hint">{touched && empty ? <span className="event-field-error">Không thể gửi nội dung trống.</span> : 'Không thể gửi nội dung trống.'}</p>
        {error && <div className="event-banner error" role="alert">{error}</div>}
        <div className="event-actions">
          <button type="button" className="event-secondary-button" disabled={busy} onClick={onCancel}>Hủy</button>
          <button type="submit" className="primary-button small" disabled={busy}>{busy ? 'Đang gửi…' : 'Gửi câu hỏi'}</button>
        </div>
      </form>
    </ReservationDialog>
  )
}

/** B7-a2 — close because the venue cannot serve the event. */
export function CloseDialog({
  busy, error, onCancel, onSubmit,
}: {
  busy: boolean
  error: string
  onCancel: () => void
  onSubmit: (reason: CloseReasonCode, explanation: string) => void
}) {
  const [reason, setReason] = useState<CloseReasonCode>('date_full')
  const [explanation, setExplanation] = useState('')
  const [touched, setTouched] = useState(false)
  const empty = !explanation.trim()

  return (
    <ReservationDialog label="Đóng yêu cầu không phục vụ được" className="event-confirm-dialog" busy={busy} onClose={onCancel}>
      <h3>Đóng yêu cầu · không phục vụ được</h3>
      <p>Yêu cầu chuyển sang “Đóng · không phục vụ được” và giữ nguyên lịch sử.</p>
      <div className="event-reason-chips" role="group" aria-label="Lý do đóng">
        {(Object.keys(CLOSE_REASON_LABELS) as CloseReasonCode[]).map((code) => (
          <button type="button" key={code} aria-pressed={reason === code} onClick={() => setReason(code)}>{CLOSE_REASON_LABELS[code]}</button>
        ))}
      </div>
      <form onSubmit={(event) => { event.preventDefault(); setTouched(true); if (!empty) onSubmit(reason, explanation.trim()) }}>
        <label>
          Giải thích cho khách *
          <textarea value={explanation} maxLength={1000} onChange={(event) => setExplanation(event.target.value)} aria-invalid={touched && empty}
            placeholder="Rất tiếc ngày này nhà hàng đã nhận tiệc riêng cả tầng. Mời anh/chị cân nhắc ngày khác." />
        </label>
        <p className="event-hint">{touched && empty ? <span className="event-field-error">Bắt buộc nhập giải thích cho khách.</span> : 'Bắt buộc — hiển thị cho khách hàng.'}</p>
        {error && <div className="event-banner error" role="alert">{error}</div>}
        <div className="event-actions">
          <button type="button" className="event-secondary-button" disabled={busy} onClick={onCancel}>Quay lại</button>
          <button type="submit" className="primary-button small" disabled={busy}>{busy ? 'Đang đóng…' : 'Đóng yêu cầu'}</button>
        </div>
      </form>
    </ReservationDialog>
  )
}
