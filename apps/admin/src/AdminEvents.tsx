import { useCallback, useEffect, useState } from 'react'
import {
  adminDecideEventCancellation,
  listAdminEvents,
  requestErrorMessage,
} from '@dinevina/shared'
import type { EventInquiry, StaffVenueOption } from '@dinevina/shared'
import { eventStatusLabel, eventStatusTone, formatBookingDate } from '@dinevina/shared'
import AdminEventDetail from './AdminEventDetail'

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
      setError(requestErrorMessage(err, 'Không tải được dữ liệu yêu cầu tiệc.'))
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
      setNotice(decision === 'approve' ? 'Đã duyệt hủy tiệc và nhả chỗ đã giữ.' : 'Đã từ chối yêu cầu hủy tiệc.')
    } catch (err) {
      setError(requestErrorMessage(err, 'Không thể xử lý quyết định hủy.'))
      await load()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="av2-split" aria-busy={loading}>
      <section className="av2-panel av2-queue" aria-labelledby="admin-events-queue">
        <div className="av2-queue-head">
          <h2 id="admin-events-queue">Yêu cầu tiệc</h2>
          <span className="av2-count">{items.length}</span>
          <button type="button" className="av2-link-btn" onClick={() => void load()} disabled={loading}>
            Làm mới
          </button>
        </div>

        <div className="av2-filters">
          <label>
            <span>Nhà hàng</span>
            <select aria-label="Lọc nhà hàng" value={venueFilter} onChange={(e) => setVenueFilter(e.target.value)}>
              <option value="">Tất cả nhà hàng</option>
              {venues.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
          </label>
          <label>
            <span>Trạng thái</span>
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
          </label>
          <label>
            <span>Tìm kiếm</span>
            <input
              type="search"
              aria-label="Tìm mã yêu cầu hoặc khách"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm mã EV-, khách hoặc dịp..."
            />
          </label>
        </div>

        {loading ? (
          <p className="av2-empty" role="status">Đang tải yêu cầu tiệc...</p>
        ) : error && !items.length ? null : items.length === 0 ? (
          <p className="av2-empty">Không tìm thấy yêu cầu đặt tiệc phù hợp.</p>
        ) : (
          <ul className="av2-queue-list">
            {items.map((item) => {
              const active = selected?.id === item.id
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className={`av2-queue-item${active ? ' active' : ''}`}
                    aria-pressed={active}
                    onClick={() => {
                      setSelectedId(item.id)
                      setReason('')
                    }}
                  >
                    <b>{item.inquiry_code}</b>
                    <small>{item.occasion} · {item.venue_name}</small>
                    <small>{item.customer_name} · {formatBookingDate(item.preferred_date)}</small>
                    {item.cancellation_pending && <small className="av2-flag">Chờ duyệt hủy tiệc</small>}
                    <span className={`staff-badge ${eventStatusTone(item.status)}`}>{eventStatusLabel(item.status)}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <div className="av2-detail-col">
        {error && (
          <div className="staff-alert error" role="alert">
            <span>! {error}</span>
            {!items.length && <button type="button" className="outline-button" onClick={() => void load()}>Thử lại</button>}
          </div>
        )}
        {notice && <div className="workspace-message" role="status">{notice}</div>}
        {selected ? (
          <AdminEventDetail
            event={selected}
            reason={reason}
            busy={busy}
            onReasonChange={setReason}
            onDecide={(decision) => void decide(decision)}
          />
        ) : (
          !loading && (
            <div className="av2-panel av2-placeholder">
              <p>Chọn một yêu cầu tiệc để xem lịch sử báo giá, slot giữ chỗ và nhật ký.</p>
            </div>
          )
        )}
      </div>
    </div>
  )
}
