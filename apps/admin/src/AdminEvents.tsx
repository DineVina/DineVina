import { useCallback, useEffect, useState } from 'react'
import {
  adminDecideEventCancellation,
  eventActionLabel,
  getActorRoleLabel,
  eventStatusLabel,
  eventStatusTone,
  formatBookingDate,
  formatVnd,
  listAdminEvents,
} from '@dinevina/shared'
import type { EventInquiry, StaffVenueOption } from '@dinevina/shared'

export default function AdminEvents({ venues }: { venues: StaffVenueOption[] }) {
  const [items, setItems] = useState<EventInquiry[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [venueFilter, setVenueFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [query, setQuery] = useState('')
  const [reason, setReason] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await listAdminEvents({
        venue_id: venueFilter || undefined,
        status: statusFilter || undefined,
        q: query.trim() || undefined,
      })
      setItems(data)
      setSelectedId((prev) => (data.some((d) => d.id === prev) ? prev : data[0]?.id ?? ''))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được dữ liệu yêu cầu tiệc.')
    } finally {
      setLoading(false)
    }
  }, [venueFilter, statusFilter, query])

  useEffect(() => {
    void load()
  }, [load])

  const selected = items.find((i) => i.id === selectedId) ?? items[0] ?? null

  async function decide(decision: 'approve' | 'reject') {
    if (!selected || !reason.trim()) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const updated = await adminDecideEventCancellation(selected.id, {
        decision,
        reason: reason.trim(),
        expected_version: selected.version,
      })
      setItems((prev) => prev.map((it) => (it.id === updated.id ? updated : it)))
      setReason('')
      setNotice(decision === 'approve' ? 'Đã duyệt hủy tiệc và nhả chỗ F7.' : 'Đã từ chối yêu cầu hủy tiệc.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xử lý quyết định hủy.')
      await load()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="f7-body">
      <div className="detail-section-heading">
        <div>
          <h2>Giám sát yêu cầu đặt tiệc (UC-A04)</h2>
          <p>Tra cứu lịch sử trao đổi, báo giá, slot giữ chỗ F7 và xử lý yêu cầu hủy tiệc.</p>
        </div>
        <button type="button" className="outline-button" onClick={() => void load()} disabled={loading}>
          Làm mới
        </button>
      </div>

      <div className="f7-filter-row">
        <select aria-label="Lọc nhà hàng" value={venueFilter} onChange={(e) => setVenueFilter(e.target.value)}>
          <option value="">Tất cả nhà hàng</option>
          {venues.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
        </select>
        <select aria-label="Lọc trạng thái" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">Tất cả trạng thái</option>
          <option value="Submitted">Đã gửi</option>
          <option value="Under review">Đang xem xét</option>
          <option value="Clarification requested">Cần làm rõ</option>
          <option value="Proposal sent">Đã gửi đề xuất</option>
          <option value="Revision requested">Xin chỉnh sửa</option>
          <option value="Proposal accepted">Khách đã chấp nhận</option>
          <option value="Event confirmed">Đã xác nhận</option>
          <option value="Closed">Đã đóng</option>
          <option value="Cancelled">Đã hủy</option>
        </select>
        <input
          aria-label="Tìm mã yêu cầu hoặc khách"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm mã EV-, khách hoặc dịp..."
        />
      </div>

      {error && <div className="event-error-banner" role="alert">{error}</div>}
      {notice && <div className="workspace-message" role="status">{notice}</div>}

      {loading ? (
        <p className="staff-empty" role="status">Đang tải yêu cầu tiệc...</p>
      ) : items.length === 0 ? (
        <div className="empty-inline">Không tìm thấy yêu cầu đặt tiệc phù hợp.</div>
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
                  setReason('')
                }}
              >
                <div className="record-title">
                  <strong>{item.inquiry_code}</strong>
                  <span className={`staff-badge ${eventStatusTone(item.status)}`}>
                    {eventStatusLabel(item.status)}
                  </span>
                </div>
                <small>{item.occasion} · {item.venue_name}</small>
                <small>{item.customer_name} · {formatBookingDate(item.preferred_date)}</small>
                {item.cancellation_pending && <small><b>Chờ duyệt hủy tiệc</b></small>}
              </button>
            ))}
          </div>
          {selected && (
            <article className="event-detail-card">
              <div className="record-title">
                <div>
                  <h3>{selected.occasion} · {selected.inquiry_code}</h3>
                  <small>{selected.venue_name} · Khách: {selected.customer_name} ({selected.customer_id})</small>
                </div>
                <span className={`staff-badge ${eventStatusTone(selected.status)}`}>
                  {eventStatusLabel(selected.status)}
                </span>
              </div>

              <div className="event-meta-grid">
                <div><span>Ngày giờ</span><strong>{formatBookingDate(selected.preferred_date)} {selected.preferred_time}</strong></div>
                <div><span>Số khách</span><strong>{selected.party_size} khách</strong></div>
                <div><span>Ngân sách</span><strong>{formatVnd(selected.budget_min_vnd)} – {formatVnd(selected.budget_max_vnd)}</strong></div>
                <div><span>Phiên bản</span><strong>v{selected.version}</strong></div>
              </div>

              {selected.proposals.length > 0 && (
                <div>
                  <h4>Lịch sử báo giá ({selected.proposals.length})</h4>
                  {selected.proposals.map((p) => (
                    <div key={p.id} className={`event-proposal-box ${p.is_expired ? 'expired' : ''}`} style={{ marginBottom: '0.5rem' }}>
                      <div className="record-title">
                        <strong>v{p.version} · {p.area}</strong>
                        <strong>{formatVnd(p.price_vnd)}</strong>
                      </div>
                      <p>{p.menu_summary}</p>
                      <small>{formatBookingDate(p.event_date)} {p.start_time}–{p.end_time} · {p.seats_to_reserve} ghế</small>
                    </div>
                  ))}
                </div>
              )}

              {selected.allocations.length > 0 && (
                <div>
                  <h4>Slot giữ chỗ F7</h4>
                  <div className="event-allocation-pills">
                    {selected.allocations.map((a) => (
                      <span key={a.id} className={`event-allocation-pill ${a.status === 'Released' ? 'released' : ''}`}>
                        {a.slot_date} {a.slot_time} · {a.seats_reserved} ghế ({a.status})
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {selected.cancellation_pending && (
                <div className="event-form-box">
                  <div className="event-warning-banner">
                    Yêu cầu hủy từ <b>{selected.cancellation_requested_role}</b>: {selected.cancellation_reason}
                  </div>
                  <label>
                    Lý do quyết định của quản trị viên
                    <textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Nhập lý do duyệt hoặc từ chối..." />
                  </label>
                  <div className="event-action-bar">
                    <button type="button" className="primary-button small" disabled={busy || !reason.trim()} onClick={() => void decide('approve')}>
                      Duyệt hủy & nhả chỗ
                    </button>
                    <button type="button" className="outline-button" disabled={busy || !reason.trim()} onClick={() => void decide('reject')}>
                      Từ chối hủy
                    </button>
                  </div>
                </div>
              )}

              <div>
                <h4>Nhật ký kiểm toán</h4>
                <ul className="event-timeline">
                  {selected.activities.map((a) => (
                    <li key={a.id}>
                      <strong>{eventActionLabel(a.action)}</strong> ({getActorRoleLabel(a.actor_role)})
                      {a.message && <div>{a.message}</div>}
                      <small>{new Date(a.created_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</small>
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
