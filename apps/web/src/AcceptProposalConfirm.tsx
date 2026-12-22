import { useEffect, useRef } from 'react'
import { formatBookingDate, formatVnd } from '@dinevina/shared'
import type { EventProposal } from '@dinevina/shared'

type Props = {
  proposal: EventProposal
  busy: boolean
  onConfirm: () => void
  onCancel: () => void
}

/** Inline confirmation shown before a customer accepts an event proposal (not reversible). */
export default function AcceptProposalConfirm({ proposal, busy, onConfirm, onCancel }: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    cancelRef.current?.focus()
  }, [])

  return (
    <div
      className="event-confirm-box"
      role="alertdialog"
      aria-labelledby="accept-proposal-title"
      aria-describedby="accept-proposal-desc"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !busy) {
          e.preventDefault()
          e.stopPropagation()
          onCancel()
        }
      }}
    >
      <h5 id="accept-proposal-title">Chấp nhận báo giá v{proposal.version}?</h5>
      <p id="accept-proposal-desc">
        {formatVnd(proposal.price_vnd)} · {formatBookingDate(proposal.event_date)} · {proposal.start_time}–
        {proposal.end_time} · {proposal.seats_to_reserve} ghế. Sau khi chấp nhận, bạn không thể xin chỉnh sửa báo giá
        này; nhà hàng sẽ kiểm tra sức chứa và xác nhận tiệc.
      </p>
      <div className="event-action-bar">
        <button type="button" className="primary-button small" disabled={busy || proposal.is_expired} onClick={onConfirm}>
          Xác nhận chấp nhận
        </button>
        <button ref={cancelRef} type="button" className="outline-button" disabled={busy} onClick={onCancel}>
          Quay lại
        </button>
      </div>
    </div>
  )
}
