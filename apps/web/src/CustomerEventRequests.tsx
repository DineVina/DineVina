import { useCallback, useEffect, useState } from 'react'
import {
  ReservationDialog, eventInquiryErrorMessage, formatVnd, listMyEventInquiries, replyToClarification,
  respondToProposal, shortDate,
} from '@dinevina/shared'
import type { EventCustomer, EventInquiry } from '@dinevina/shared'
import CustomerEventCard from './CustomerEventCard'
import type { CardIntent } from './CustomerEventCard'

export default function CustomerEventRequests({
  customer,
  onNotify,
  onRequestEvent,
}: {
  customer: EventCustomer
  onNotify: (title: string, message: string) => void
  onRequestEvent: () => void
}) {
  const [items, setItems] = useState<EventInquiry[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [busyId, setBusyId] = useState('')
  const [pending, setPending] = useState<Extract<CardIntent, { kind: 'accept' | 'decline' }> | null>(null)

  const { id: customerId, name: customerName } = customer
  const load = useCallback(async () => {
    setLoadError('')
    try {
      setItems(await listMyEventInquiries({ id: customerId, name: customerName }))
    } catch (error) {
      setLoadError(eventInquiryErrorMessage(error, 'Không tải được danh sách yêu cầu tiệc.'))
    }
  }, [customerId, customerName])

  useEffect(() => { void load() }, [load])

  async function run(intent: CardIntent) {
    setBusyId(intent.inquiry.id)
    setActionError('')
    try {
      let updated: EventInquiry
      if (intent.kind === 'reply') {
        updated = await replyToClarification(customer, intent.inquiry.id, intent.body)
        onNotify('Đã gửi trả lời', `${intent.inquiry.venue_name} sẽ tiếp tục xem xét yêu cầu.`)
      } else if (intent.kind === 'revise') {
        updated = await respondToProposal(customer, intent.inquiry.id, intent.proposal.version, 'request_revision', intent.note)
        onNotify('Đã gửi yêu cầu chỉnh sửa', `${intent.inquiry.venue_name} sẽ gửi phiên bản đề xuất mới.`)
      } else {
        updated = await respondToProposal(customer, intent.inquiry.id, intent.proposal.version, intent.kind)
        onNotify(
          intent.kind === 'accept' ? 'Đề xuất đã được chấp nhận' : 'Đã từ chối đề xuất',
          intent.kind === 'accept' ? 'Nhà hàng sẽ kiểm tra sức chứa và xác nhận tiệc.' : 'Yêu cầu tiệc đã được đóng.',
        )
      }
      setItems((list) => (list ?? []).map((item) => (item.id === updated.id ? updated : item)))
      setPending(null)
    } catch (error) {
      setActionError(eventInquiryErrorMessage(error))
      setPending(null)
    } finally {
      setBusyId('')
    }
  }

  return (
    <div>
      <div className="detail-section-heading">
        <div>
          <h3>Yêu cầu tiệc & trao đổi</h3>
          <p>Theo dõi đề xuất, điều kiện và lịch sử hội thoại</p>
        </div>
        <span>{items?.length ?? 0} yêu cầu</span>
      </div>

      {actionError && <div className="event-banner error" role="alert">{actionError} <button type="button" className="event-link-button" onClick={() => void load()}>Tải lại</button></div>}

      {loadError ? (
        <div className="empty-inline" role="alert">
          <p>{loadError}</p>
          <button type="button" className="event-secondary-button" onClick={() => void load()}>Thử lại</button>
        </div>
      ) : items === null ? (
        <p className="staff-empty" role="status">Đang tải yêu cầu tiệc…</p>
      ) : items.length === 0 ? (
        <div className="empty-inline">
          <p>Bạn chưa gửi yêu cầu tiệc nào.</p>
          <button type="button" className="primary-button small" onClick={onRequestEvent}>Gửi yêu cầu đặt tiệc</button>
        </div>
      ) : (
        <div className="event-request-list">
          {items.map((item) => (
            <CustomerEventCard key={`${item.id}-${item.updated_at}`} inquiry={item} busy={busyId === item.id} onIntent={(intent) => {
              if (intent.kind === 'accept' || intent.kind === 'decline') setPending(intent)
              else void run(intent)
            }} />
          ))}
        </div>
      )}

      {pending && (
        <ReservationDialog
          label={pending.kind === 'accept' ? 'Chấp nhận đề xuất tiệc' : 'Từ chối đề xuất tiệc'}
          className="event-confirm-dialog"
          busy={busyId === pending.inquiry.id}
          onClose={() => setPending(null)}
        >
          <h3>{pending.kind === 'accept' ? 'Chấp nhận đề xuất tiệc?' : 'Từ chối đề xuất này?'}</h3>
          {pending.kind === 'accept' ? (
            <p>
              Gói {formatVnd(pending.proposal.total_vnd)} cho {pending.inquiry.party_size} khách, {shortDate(pending.proposal.event_date)}{' '}
              {pending.proposal.start_time}–{pending.proposal.end_time} tại {pending.inquiry.venue_name}. {pending.proposal.terms}{' '}
              Tiệc chỉ được chốt sau khi nhà hàng xác nhận.
            </p>
          ) : (
            <p>Yêu cầu tiệc với {pending.inquiry.venue_name} sẽ được đóng. Nếu chỉ muốn đổi vài chi tiết, hãy chọn “Xin chỉnh sửa”.</p>
          )}
          <div className="event-actions">
            <button type="button" className="event-secondary-button" disabled={Boolean(busyId)} onClick={() => setPending(null)}>Xem lại</button>
            <button type="button" className="primary-button small" disabled={Boolean(busyId)} onClick={() => void run(pending)}>
              {busyId ? 'Đang gửi…' : pending.kind === 'accept' ? 'Chấp nhận' : 'Từ chối đề xuất'}
            </button>
          </div>
        </ReservationDialog>
      )}
    </div>
  )
}
