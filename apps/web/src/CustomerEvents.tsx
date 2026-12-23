import { useCallback, useEffect, useRef, useState } from 'react'
import {
  customerEventAction,
  eventActionLabel,
  eventStatusLabel,
  eventStatusTone,
  formatBookingDate,
  formatVnd,
  getActorRoleLabel,
  listCustomerEvents,
  requestErrorMessage,
} from '@dinevina/shared'
import AcceptProposalConfirm from './AcceptProposalConfirm'
import type { EventInquiry } from '@dinevina/shared'

export default function CustomerEvents() {
  const [items, setItems] = useState<EventInquiry[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [note, setNote] = useState('')
  const [confirmingAccept, setConfirmingAccept] = useState(false)
  const acceptButtonRef = useRef<HTMLButtonElement>(null)

  const load = useCallback(async () => {
    setConfirmingAccept(false)
    setLoading(true)
    setError('')
    try {
      const data = await listCustomerEvents()
      setItems(data)
      setSelectedId((prev) => (data.some((d) => d.id === prev) ? prev : data[0]?.id ?? ''))
    } catch (err) {
      setError(requestErrorMessage(err, 'Không tải được danh sách yêu cầu tiệc.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const selected = items.find((item) => item.id === selectedId) ?? items[0] ?? null
  const latestProposal = selected?.proposals[selected.proposals.length - 1] ?? null

  async function runAction(
    action: 'reply' | 'revise' | 'decline' | 'accept' | 'cancellation-requests',
    body: Record<string, unknown>,
    successMsg: string,
  ) {
    if (!selected) return
    setBusy(true)
    setError('')
    setNotice('')
    setConfirmingAccept(false)
    try {
      const updated = await customerEventAction(selected.id, action, {
        ...body,
        expected_version: selected.version,
      })
      setItems((prev) => prev.map((it) => (it.id === updated.id ? updated : it)))
      setNote('')
      setNotice(successMsg)
    } catch (err) {
      setError(requestErrorMessage(err, 'Thao tác không thành công.'))
      await load()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <div className="detail-section-heading">
        <div>
          <h3>Yêu cầu tiệc & báo giá</h3>
          <p>Theo dõi đề xuất nhiều phiên bản, xác nhận điều khoản và lịch sử trao đổi.</p>
        </div>
        <button type="button" className="outline-button" onClick={() => void load()} disabled={loading}>
          Làm mới
        </button>
      </div>
      {error && (
        <div className="event-error-banner" role="alert">
          <span>{error}</span>
          {!items.length && <button type="button" className="outline-button" onClick={() => void load()}>Thử lại</button>}
        </div>
      )}
      {notice && <div className="workspace-message" role="status">{notice}</div>}
      {loading ? (
        <p className="staff-empty" role="status">Đang tải yêu cầu đặt tiệc...</p>
      ) : error && !items.length ? null : items.length === 0 ? (
        <div className="empty-inline">Bạn chưa gửi yêu cầu đặt tiệc nào.</div>
      ) : (
        <div className="event-panel-grid">
          <div className="event-queue-list">
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`event-queue-item ${selected?.id === item.id ? 'active' : ''}`}
                onClick={() => {
                  setSelectedId(item.id)
                  setNote('')
                  setConfirmingAccept(false)
                  setError('')
                  setNotice('')
                }}
              >
                <div className="record-title">
                  <strong>{item.occasion}</strong>
                  <span className={`staff-badge ${eventStatusTone(item.status)}`}>
                    {eventStatusLabel(item.status)}
                  </span>
                </div>
                <small>{item.inquiry_code} · {item.venue_name}</small>
                <small>{formatBookingDate(item.preferred_date)} · {item.party_size} khách</small>
              </button>
            ))}
          </div>

          {selected && (
            <article className="event-detail-card">
              <div className="record-title">
                <div>
                  <h4>{selected.occasion} · {selected.venue_name}</h4>
                  <small>Mã {selected.inquiry_code}</small>
                </div>
                <span className={`staff-badge ${eventStatusTone(selected.status)}`}>
                  {eventStatusLabel(selected.status)}
                </span>
              </div>

              <div className="event-meta-grid">
                <div><span>Ngày mong muốn</span><strong>{formatBookingDate(selected.preferred_date)} {selected.preferred_time}</strong></div>
                <div><span>Số khách</span><strong>{selected.party_size} khách</strong></div>
                <div><span>Ngân sách</span><strong>{formatVnd(selected.budget_min_vnd)} – {formatVnd(selected.budget_max_vnd)}</strong></div>
                <div><span>Liên hệ</span><strong>{selected.customer_phone}</strong></div>
              </div>

              {selected.special_needs && <p><b>Yêu cầu đặc biệt:</b> {selected.special_needs}</p>}
              {selected.closed_reason && <div className="event-warning-banner"><b>Lý do đóng:</b> {selected.closed_reason}</div>}
              {selected.cancellation_pending && (
                <div className="event-warning-banner">
                  Đang chờ duyệt hủy tiệc ({selected.cancellation_reason}). Chỗ vẫn được giữ cho đến khi đối tác hoặc quản trị duyệt.
                </div>
              )}

              {latestProposal && (
                <section className={`event-proposal-box ${latestProposal.is_expired ? 'expired' : ''}`}>
                  <div className="record-title">
                    <h5>Báo giá v{latestProposal.version}</h5>
                    <strong>{formatVnd(latestProposal.price_vnd)}</strong>
                  </div>
                  <p><b>Khu vực:</b> {latestProposal.area}</p>
                  <p><b>Thực đơn:</b> {latestProposal.menu_summary}</p>
                  <p>
                    <b>Khung giờ giữ chỗ:</b> {formatBookingDate(latestProposal.event_date)} ·{' '}
                    {latestProposal.start_time}–{latestProposal.end_time} ·{' '}
                    <b>{latestProposal.seats_to_reserve} ghế</b>
                  </p>
                  {latestProposal.seats_to_reserve !== selected.party_size && (
                    <div className="event-warning-banner">
                      Lưu ý: số ghế giữ chỗ ({latestProposal.seats_to_reserve}) khác số khách dự kiến ({selected.party_size}).
                    </div>
                  )}
                  <p><b>Điều khoản:</b> {latestProposal.terms}</p>
                  <small>
                    Hiệu lực đến: {new Date(latestProposal.expires_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
                    {latestProposal.is_expired ? ' (Đã hết hạn)' : ''}
                  </small>
                </section>
              )}

              {selected.allocations.length > 0 && (
                <div>
                  <h5>Các khung giờ giữ chỗ</h5>
                  <div className="event-allocation-pills">
                    {selected.allocations.map((alloc) => (
                      <span
                        key={alloc.id}
                        className={`event-allocation-pill ${alloc.status === 'Released' ? 'released' : ''}`}
                      >
                        {alloc.slot_time} ({alloc.seats_reserved} ghế)
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {(selected.status === 'Clarification requested' ||
                selected.status === 'Proposal sent' ||
                (selected.status === 'Event confirmed' && !selected.cancellation_pending)) && (
                <div className="event-form-box">
                  <label>
                    {selected.status === 'Clarification requested'
                      ? 'Phản hồi làm rõ cho nhà hàng'
                      : selected.status === 'Event confirmed'
                        ? 'Lý do yêu cầu hủy tiệc'
                        : 'Ghi chú (khi xin chỉnh sửa hoặc từ chối)'}
                    <textarea
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Nhập nội dung..."
                    />
                  </label>
                  <div className="event-action-bar">
                    {selected.status === 'Clarification requested' && (
                      <button
                        type="button"
                        className="primary-button small"
                        disabled={busy || !note.trim()}
                        onClick={() => void runAction('reply', { message: note.trim() }, 'Đã gửi phản hồi làm rõ.')}
                      >
                        Gửi phản hồi
                      </button>
                    )}
                    {selected.status === 'Proposal sent' && latestProposal && (
                      <>
                        <button
                          type="button"
                          className="primary-button small"
                          ref={acceptButtonRef}
                          disabled={busy || latestProposal.is_expired}
                          aria-expanded={confirmingAccept}
                          onClick={() => setConfirmingAccept(true)}
                        >
                          Chấp nhận báo giá v{latestProposal.version}
                        </button>
                        <button
                          type="button"
                          className="outline-button"
                          disabled={busy || !note.trim()}
                          onClick={() => void runAction('revise', { message: note.trim() }, 'Đã gửi yêu cầu chỉnh sửa báo giá.')}
                        >
                          Xin chỉnh sửa
                        </button>
                        <button
                          type="button"
                          className="outline-button"
                          disabled={busy}
                          onClick={() =>
                            void runAction('decline', { reason: note.trim() || 'Khách từ chối báo giá.' }, 'Đã từ chối báo giá.')
                          }
                        >
                          Từ chối
                        </button>
                      </>
                    )}
                    {selected.status === 'Event confirmed' && !selected.cancellation_pending && (
                      <button
                        type="button"
                        className="outline-button"
                        disabled={busy || !note.trim()}
                        onClick={() =>
                          void runAction(
                            'cancellation-requests',
                            { reason: note.trim() },
                            'Đã gửi yêu cầu hủy tiệc. Chỗ vẫn được giữ chờ duyệt.',
                          )
                        }
                      >
                        Gửi yêu cầu hủy tiệc
                      </button>
                    )}
                  </div>
                  {confirmingAccept && selected.status === 'Proposal sent' && latestProposal && (
                    <AcceptProposalConfirm
                      proposal={latestProposal}
                      busy={busy}
                      onCancel={() => {
                        setConfirmingAccept(false)
                        acceptButtonRef.current?.focus()
                      }}
                      onConfirm={() =>
                        void runAction(
                          'accept',
                          { proposal_id: latestProposal.id },
                          'Đã chấp nhận báo giá. Đang chờ đối tác kiểm tra sức chứa và xác nhận.',
                        )
                      }
                    />
                  )}
                </div>
              )}

              <div>
                <h5>Lịch sử trao đổi</h5>
                <ul className="event-timeline">
                  {selected.activities.map((act) => (
                    <li key={act.id}>
                      <strong>{eventActionLabel(act.action)}</strong> ({getActorRoleLabel(act.actor_role)})
                      {act.message && <div>{act.message}</div>}
                      <small>{new Date(act.created_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</small>
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          )}
        </div>
      )}
    </div>
  )
}
