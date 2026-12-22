import { RESERVATION_ARRIVAL_GRACE_MINUTES } from '@dinevina/shared'
import { useEffect, useRef } from 'react'
import type { FormEvent } from 'react'

export type ReasonActionMode = 'decline' | 'cancel' | 'no-show'

export const REASON_ACTION_CONFIG: Record<
  ReasonActionMode,
  { title: string; label: string; required: boolean; placeholder: string; submitLabel: string }
> = {
  decline: {
    title: 'Từ chối yêu cầu đặt bàn',
    label: 'Lý do từ chối (bắt buộc)',
    required: true,
    placeholder: 'VD: Hết bàn khu vực phòng lạnh vào khung giờ này...',
    submitLabel: 'Xác nhận từ chối',
  },
  cancel: {
    title: 'Hủy vận hành từ phía nhà hàng',
    label: 'Lời nhắn gửi khách và lý do hủy (bắt buộc)',
    required: true,
    placeholder: 'VD: Sự cố kỹ thuật/bảo trì khu vực bếp đột xuất...',
    submitLabel: 'Xác nhận hủy đơn',
  },
  'no-show': {
    title: 'Đánh dấu khách không đến (No-show)',
    label: `Ghi chú (không bắt buộc — chỉ áp dụng sau ${RESERVATION_ARRIVAL_GRACE_MINUTES} phút kể từ giờ hẹn)`,
    required: false,
    placeholder: 'VD: Đã liên hệ điện thoại nhưng khách không nghe máy...',
    submitLabel: 'Xác nhận khách không đến',
  },
}

export default function PartnerReasonCard({
  mode,
  reservationCode,
  reasonInput,
  reasonError,
  busy,
  onReasonChange,
  onClose,
  onSubmit,
}: {
  mode: ReasonActionMode
  reservationCode: string
  reasonInput: string
  reasonError: string
  busy: boolean
  onReasonChange: (value: string) => void
  onClose: () => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}) {
  const cfg = REASON_ACTION_CONFIG[mode]
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const formRef = useRef<HTMLFormElement>(null)

  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    textareaRef.current?.focus()
  }, [mode, reservationCode])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') closeRef.current() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <form
      ref={formRef}
      className="staff-reason-card"
      role="dialog"
      aria-modal="true"
      aria-labelledby="partner-reason-title"
      onSubmit={onSubmit}
    >
      <div className="staff-reason-header">
        <h4 id="partner-reason-title">
          {cfg.title} · <code>{reservationCode}</code>
        </h4>
        <button type="button" className="outline-button" onClick={onClose}>
          Đóng
        </button>
      </div>
      {mode === 'cancel' && <p>Lời nhắn được lưu để gửi email khi đặt bàn có địa chỉ email và tính năng gửi được bật.</p>}
      <label>
        <span>{cfg.label}</span>
        <textarea
          ref={textareaRef}
          rows={3}
          maxLength={500}
          value={reasonInput}
          placeholder={cfg.placeholder}
          aria-invalid={Boolean(reasonError)}
          aria-describedby={reasonError ? 'partner-reason-error' : undefined}
          onChange={(event) => onReasonChange(event.target.value)}
        />
      </label>
      {reasonError && (
        <p id="partner-reason-error" className="staff-inline-error" role="alert">
          {reasonError}
        </p>
      )}
      <div className="staff-action-row">
        <button type="submit" className="primary-button small" disabled={busy}>
          {busy ? 'Đang xử lý…' : cfg.submitLabel}
        </button>
      </div>
    </form>
  )
}
